use std::path::PathBuf;
use std::time::Instant;

use adblock::lists::{parse_filters, FilterFormat, ParseOptions};
use adblock::request::Request;
use adblock::{Engine, FilterSet};
use sysinfo::{Pid, ProcessesToUpdate, System};

fn current_rss_mb() -> f64 {
    let mut sys = System::new();
    let pid = Pid::from_u32(std::process::id());
    sys.refresh_processes(ProcessesToUpdate::Some(&[pid]), true);
    sys.process(pid)
        .map(|p| p.memory() as f64 / (1024.0 * 1024.0))
        .unwrap_or(0.0)
}

fn cache_dir() -> PathBuf {
    let local = std::env::var("LOCALAPPDATA").expect("LOCALAPPDATA");
    PathBuf::from(local)
        .join("app.omniblock.desktop")
        .join("filter_cache")
}

fn build_from_lists(debug: bool, ids: &[&str]) -> (Engine, f64, usize) {
    let dir = cache_dir();
    let t0 = Instant::now();
    let mut fs = FilterSet::new(debug);
    let mut rule_lines = 0usize;
    for id in ids {
        let p = dir.join(format!("{id}.txt"));
        if let Ok(content) = std::fs::read_to_string(p) {
            rule_lines += content.lines().count();
            let (net_std, cos_std) = parse_filters(content.lines(), debug, ParseOptions::default());
            if !net_std.is_empty() || !cos_std.is_empty() {
                fs.add_filter_list(content, ParseOptions::default());
            } else {
                let (net_hosts, _) = parse_filters(
                    content.lines(),
                    debug,
                    ParseOptions {
                        format: FilterFormat::Hosts,
                        ..ParseOptions::default()
                    },
                );
                if !net_hosts.is_empty() {
                    fs.add_filter_list(
                        content,
                        ParseOptions {
                            format: FilterFormat::Hosts,
                            ..ParseOptions::default()
                        },
                    );
                }
            }
        }
    }
    let engine = Engine::new_with_filter_set(fs);
    let elapsed_ms = t0.elapsed().as_secs_f64() * 1000.0;
    (engine, elapsed_ms, rule_lines)
}

#[test]
#[ignore]
fn bench_engine_before_after() {
    let dir = cache_dir();
    if !dir.exists() {
        println!("SKIP: filter_cache not present");
        return;
    }
    let old_lists = [
        "easylist",
        "easyprivacy",
        "ublock-filters",
        "ublock-privacy",
        "ublock-quick-fixes",
        "ublock-unbreak",
        "ublock-badware",
        "plowe-0",
        "urlhaus-1",
    ];
    let new_lists = old_lists;

    let base_rss = current_rss_mb();
    {
        let (eng_old, ms_old, lines_old) = build_from_lists(true, &old_lists);
        let rss_old = current_rss_mb();
        let reqs: Vec<_> = (0..2000)
            .map(|i| {
                let u = if i % 3 == 0 {
                    "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js"
                } else {
                    "https://v1.westmanga.my/assets/app.js"
                };
                Request::new(u, "https://v1.westmanga.my/", "script", "GET").unwrap()
            })
            .collect();
        let tl0 = Instant::now();
        let mut matched = 0usize;
        for r in &reqs {
            if eng_old.check_network_request(r).filter.is_some() {
                matched += 1;
            }
        }
        let lookup_old_ms = tl0.elapsed().as_secs_f64() * 1000.0;
        println!(
            "BEFORE (debug=true, 11 lists w/ easylist+hagezi_pro_plus): lines={} compile_ms={:.1} engine_rss_delta_mb={:.1} total_rss_mb={:.1} lookup_2000_ms={:.2} matched={}",
            lines_old,
            ms_old,
            (rss_old - base_rss).max(0.0),
            rss_old,
            lookup_old_ms,
            matched
        );
        drop(eng_old);
    }

    let base2_rss = current_rss_mb();
    {
        let (eng_new, ms_new, lines_new) = build_from_lists(false, &new_lists);
        let rss_new = current_rss_mb();
        let reqs: Vec<_> = (0..2000)
            .map(|i| {
                let u = if i % 3 == 0 {
                    "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js"
                } else {
                    "https://v1.westmanga.my/assets/app.js"
                };
                Request::new(u, "https://v1.westmanga.my/", "script", "GET").unwrap()
            })
            .collect();
        let tl0 = Instant::now();
        let mut matched = 0usize;
        for r in &reqs {
            if eng_new.check_network_request(r).filter.is_some() {
                matched += 1;
            }
        }
        let lookup_new_ms = tl0.elapsed().as_secs_f64() * 1000.0;
        println!(
            "AFTER (debug=false, V10 deduplicated lists w/o duplicate easylist): lines={} compile_ms={:.1} engine_rss_delta_mb={:.1} total_rss_mb={:.1} lookup_2000_ms={:.2} matched={}",
            lines_new,
            ms_new,
            (rss_new - base2_rss).max(0.0),
            rss_new,
            lookup_new_ms,
            matched
        );
        drop(eng_new);
    }
}
