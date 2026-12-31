use std::net::{IpAddr, Ipv4Addr, Ipv6Addr, SocketAddr};
use std::sync::Arc;
use std::time::Duration;

use hickory_proto::op::{Message, MessageType, OpCode, ResponseCode};
use hickory_proto::rr::rdata::{A, AAAA};
use hickory_proto::rr::{RData, Record, RecordType};
use hickory_proto::serialize::binary::{BinDecodable, BinEncodable};
use hickory_resolver::config::{
    LookupIpStrategy, NameServerConfigGroup, ResolverConfig, ResolverOpts,
};
use hickory_resolver::TokioAsyncResolver;
use tokio::net::UdpSocket;
use tokio::sync::watch;

use crate::engine::FilterEngine;
use crate::error::OmniBlockError;
use crate::parental::ParentalGuard;

pub struct DnsSinkholeHandle {
    pub port: u16,
    shutdown_tx: watch::Sender<bool>,
}

impl DnsSinkholeHandle {
    pub fn stop(&self) {
        let _ = self.shutdown_tx.send(true);
    }
}

pub type DnsBlockCallback = Arc<dyn Fn(&str, &str) + Send + Sync>;

pub fn start_dns_sinkhole(
    filter_engine: Arc<FilterEngine>,
    parental_guard: Arc<ParentalGuard>,
    on_block: DnsBlockCallback,
) -> Result<DnsSinkholeHandle, OmniBlockError> {
    let std_socket = std::net::UdpSocket::bind("127.0.0.1:0")?;
    std_socket.set_nonblocking(true)?;
    let port = std_socket.local_addr()?.port();
    let (shutdown_tx, mut shutdown_rx) = watch::channel(false);

    tauri::async_runtime::spawn(async move {
        let Ok(socket) = UdpSocket::from_std(std_socket) else {
            return;
        };
        let socket = Arc::new(socket);
        let ns_v4 = NameServerConfigGroup::from_ips_clear(
            &[
                IpAddr::V4(Ipv4Addr::new(1, 1, 1, 1)),
                IpAddr::V4(Ipv4Addr::new(1, 0, 0, 1)),
            ],
            53,
            true,
        );
        let mut opts = ResolverOpts::default();
        opts.ip_strategy = LookupIpStrategy::Ipv4thenIpv6;
        opts.timeout = Duration::from_secs(3);
        let resolver =
            TokioAsyncResolver::tokio(ResolverConfig::from_parts(None, vec![], ns_v4), opts);
        let doh_client = reqwest::Client::builder()
            .no_proxy()
            .use_rustls_tls()
            .connect_timeout(Duration::from_secs(3))
            .timeout(Duration::from_secs(4))
            .build()
            .unwrap_or_default();
        let resolver = Arc::new(resolver);
        let doh_client = Arc::new(doh_client);
        let mut buf = vec![0u8; 4096];

        loop {
            tokio::select! {
                _ = shutdown_rx.changed() => {
                    if *shutdown_rx.borrow() {
                        break;
                    }
                }
                recv = socket.recv_from(&mut buf) => {
                    let Ok((len, peer)) = recv else { continue };
                    let packet = buf[..len].to_vec();
                    let sock = socket.clone();
                    let res = resolver.clone();
                    let doh = doh_client.clone();
                    let eng = filter_engine.clone();
                    let par = parental_guard.clone();
                    let cb = on_block.clone();
                    tokio::spawn(async move {
                        if let Some(reply) = handle_dns_packet(&packet, &res, &doh, &eng, &par, &cb).await {
                            let _ = sock.send_to(&reply, peer).await;
                        }
                    });
                }
            }
        }
    });

    Ok(DnsSinkholeHandle { port, shutdown_tx })
}

async fn handle_dns_packet(
    packet: &[u8],
    resolver: &TokioAsyncResolver,
    doh_client: &reqwest::Client,
    filter_engine: &FilterEngine,
    parental_guard: &ParentalGuard,
    on_block: &DnsBlockCallback,
) -> Option<Vec<u8>> {
    let req = Message::from_bytes(packet).ok()?;
    let query = req.queries().first()?.clone();
    let qname_raw = query.name().to_utf8();
    let domain = qname_raw.trim_end_matches('.').to_string();
    let qtype = query.query_type();

    let mut resp = Message::new();
    resp.set_id(req.id());
    resp.set_message_type(MessageType::Response);
    resp.set_op_code(OpCode::Query);
    resp.set_recursion_desired(req.recursion_desired());
    resp.set_recursion_available(true);
    resp.add_query(query.clone());

    let url_to_check = format!("https://{domain}/");
    let skip_dns_block = crate::net::ca::is_connectivity_or_local_host(&domain)
        || crate::net::ca::is_protected_auth_host(&domain);
    if !skip_dns_block {
        if parental_guard.check_host(&domain).is_some() {
            on_block(&domain, "parental");
            resp.set_response_code(ResponseCode::NoError);
            match qtype {
                RecordType::A => {
                    resp.add_answer(Record::from_rdata(
                        query.name().clone(),
                        60,
                        RData::A(A(Ipv4Addr::UNSPECIFIED)),
                    ));
                }
                RecordType::AAAA => {
                    resp.add_answer(Record::from_rdata(
                        query.name().clone(),
                        60,
                        RData::AAAA(AAAA(Ipv6Addr::UNSPECIFIED)),
                    ));
                }
                _ => {
                    resp.set_response_code(ResponseCode::NXDomain);
                }
            }
            return resp.to_bytes().ok();
        }
        if let Ok(check) = filter_engine.check_url(&url_to_check, &url_to_check, "document") {
            if check.matched {
                on_block(&domain, "ads");
                resp.set_response_code(ResponseCode::NoError);
                match qtype {
                    RecordType::A => {
                        resp.add_answer(Record::from_rdata(
                            query.name().clone(),
                            60,
                            RData::A(A(Ipv4Addr::UNSPECIFIED)),
                        ));
                    }
                    RecordType::AAAA => {
                        resp.add_answer(Record::from_rdata(
                            query.name().clone(),
                            60,
                            RData::AAAA(AAAA(Ipv6Addr::UNSPECIFIED)),
                        ));
                    }
                    _ => {
                        resp.set_response_code(ResponseCode::NXDomain);
                    }
                }
                return resp.to_bytes().ok();
            }
        }
    }

    if qtype == RecordType::A {
        if let Some(ips) = crate::net::proxy::doh_lookup_ipv4_with_client(doh_client, &domain).await
        {
            let mut added = false;
            for ip in ips {
                if let IpAddr::V4(v4) = ip {
                    resp.add_answer(Record::from_rdata(
                        query.name().clone(),
                        180,
                        RData::A(A(v4)),
                    ));
                    added = true;
                }
            }
            if added {
                resp.set_response_code(ResponseCode::NoError);
                return resp.to_bytes().ok();
            }
        }
    }

    match tokio::time::timeout(
        std::time::Duration::from_secs(5),
        resolver.lookup(query.name().clone(), qtype),
    )
    .await
    {
        Ok(Ok(lookup)) => {
            resp.set_response_code(ResponseCode::NoError);
            for rdata in lookup.iter() {
                resp.add_answer(Record::from_rdata(query.name().clone(), 300, rdata.clone()));
            }
        }
        Ok(Err(_)) | Err(_) => {
            resp.set_response_code(ResponseCode::ServFail);
        }
    }

    let _ = SocketAddr::from(([127, 0, 0, 1], 0));
    resp.to_bytes().ok()
}
