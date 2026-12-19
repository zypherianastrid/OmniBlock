import * as React from 'react';
import { useSearchParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
  Box,
  Button,
  Card,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  EmptyState,
  Grid,
  Heading,
  Icon,
  Row,
  SearchInput,
  Stack,
  Text,
} from '@/ui';
import { ipc } from '@/lib/ipc';
import { useSettingsStore } from '@/features/settings/store';
import { FAQ_ITEMS, HELP_TOPICS, type HelpTopicArticle } from '@/features/help/helpData';

function getHelpTopicIcon(id: HelpTopicArticle['id']): Parameters<typeof Icon>[0]['name'] {
  switch (id) {
    case 'gettingStarted':
      return 'compass';
    case 'filters':
      return 'filter-lines';
    case 'brokenSite':
      return 'alert';
    case 'contact':
      return 'message';
  }
}

export function HelpPage() {
  const { t, i18n } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const appInfo = useSettingsStore((s) => s.appInfo);
  const version = appInfo?.version ?? '1.0.0';

  const [query, setQuery] = React.useState(() => searchParams.get('q') ?? '');
  const [activeTopic, setActiveTopic] = React.useState<HelpTopicArticle | null>(() => {
    const topicParam = searchParams.get('topic');
    return HELP_TOPICS.find((item) => item.id === topicParam) ?? null;
  });
  const [exporting, setExporting] = React.useState(false);

  const lang = i18n.language === 'en' ? 'en' : 'id';

  React.useEffect(() => {
    const topicParam = searchParams.get('topic');
    if (topicParam) {
      const found = HELP_TOPICS.find((item) => item.id === topicParam);
      if (found) setActiveTopic(found);
    }
    const qParam = searchParams.get('q');
    if (qParam !== null) {
      setQuery(qParam);
    }
  }, [searchParams]);

  const normalized = query.trim().toLowerCase();

  const filteredTopics = React.useMemo(() => {
    if (!normalized) return HELP_TOPICS;
    return HELP_TOPICS.filter((topic) => {
      const title = t(topic.titleKey).toLowerCase();
      const desc = t(topic.descKey).toLowerCase();
      const body = topic.body[lang].join(' ').toLowerCase();
      return title.includes(normalized) || desc.includes(normalized) || body.includes(normalized);
    });
  }, [normalized, t, lang]);

  const filteredFaqs = React.useMemo(() => {
    if (!normalized) return FAQ_ITEMS;
    return FAQ_ITEMS.filter((faq) => {
      const q = faq.question[lang].toLowerCase();
      const a = faq.answer[lang].toLowerCase();
      return q.includes(normalized) || a.includes(normalized);
    });
  }, [normalized, lang]);

  const handleCloseTopic = () => {
    setActiveTopic(null);
    if (searchParams.has('topic')) {
      const next = new URLSearchParams(searchParams);
      next.delete('topic');
      setSearchParams(next, { replace: true });
    }
  };

  const handleSendReport = async () => {
    setExporting(true);
    try {
      const path = await ipc.exportDiagnostics();
      toast.success(t('help.reportSuccess', { path }));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setExporting(false);
    }
  };

  return (
    <Stack className="min-h-0 flex-1 gap-[16px] xl:gap-[24px]">
      {/* Page Header */}
      <Row className="flex-wrap items-start justify-between gap-[12px] sm:gap-[16px]">
        <Box>
          <Heading level={2} className="tracking-normal">
            {t('help.title')}
          </Heading>
          <Text as="p" className="mt-[6px] mb-0 text-[13px] text-[#6B6B78] dark:text-[#9698AE]">
            {t('help.subtitle')}
          </Text>
        </Box>
      </Row>

      {/* Search */}
      <SearchInput
        aria-label={t('help.searchPlaceholder')}
        placeholder={t('help.searchPlaceholder')}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />

      {filteredTopics.length === 0 && filteredFaqs.length === 0 ? (
        <EmptyState
          title={t('help.title')}
          description={t('help.emptySearch', { query })}
        />
      ) : (
        <>
          {/* 4 Topic Cards */}
          {filteredTopics.length > 0 && (
            <Grid className="grid-cols-1 gap-[16px] md:grid-cols-2">
              {filteredTopics.map((topic) => (
                <Card
                  key={topic.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => setActiveTopic(topic)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setActiveTopic(topic);
                    }
                  }}
                  className="cursor-pointer flex-row items-center justify-between gap-[14px] transition-shadow duration-150 hover:shadow-sm focus-visible:outline-2 focus-visible:outline-[#5B3FD9]"
                >
                  <Row className="min-w-0 items-center gap-[12px]">
                    <Box className="grid h-[36px] w-[36px] flex-none place-items-center rounded-[10px] bg-[#F1EEFF] text-[#5B3FD9] dark:bg-[#242142] dark:text-[#C5B8FF]">
                      <Icon name={getHelpTopicIcon(topic.id)} size={18} />
                    </Box>
                    <Box className="min-w-0">
                      <Box className="text-[13px] font-semibold text-[#14121F] dark:text-[#F2F2F8]">
                        {t(topic.titleKey)}
                      </Box>
                      <Box className="mt-[2px] text-[12px] leading-[1.5] text-[#6B6B78] dark:text-[#9698AE]">
                        {t(topic.descKey)}
                      </Box>
                    </Box>
                  </Row>
                  <Box className="flex-none text-[#6B6B78] dark:text-[#9698AE]">
                    <Icon name="chevron-right" size={16} />
                  </Box>
                </Card>
              ))}
            </Grid>
          )}

          {/* FAQ Accordion */}
          {filteredFaqs.length > 0 && (
            <Card>
              <Row className="mb-[8px] gap-[10px]">
                <Box className="grid h-[28px] w-[28px] flex-none place-items-center rounded-[8px] bg-[#F1EEFF] text-[#5B3FD9] dark:bg-[#242142] dark:text-[#C5B8FF]">
                  <Icon name="help" size={15} />
                </Box>
                <Box className="text-[13px] font-semibold text-[#14121F] dark:text-[#F2F2F8]">
                  {t('help.faqTitle')}
                </Box>
              </Row>
              <Accordion type="single" collapsible>
                {filteredFaqs.map((faq) => (
                  <AccordionItem key={faq.id} value={faq.id}>
                    <AccordionTrigger>{faq.question[lang]}</AccordionTrigger>
                    <AccordionContent>{faq.answer[lang]}</AccordionContent>
                  </AccordionItem>
                ))}
              </Accordion>
            </Card>
          )}
        </>
      )}

      {/* Bottom Diagnostics Card */}
      <Card className="flex-col items-start justify-between gap-[16px] sm:flex-row sm:items-center">
        <Row className="items-center gap-[12px]">
          <Box className="grid h-[36px] w-[36px] flex-none place-items-center rounded-[10px] bg-[#F1EEFF] text-[#5B3FD9] dark:bg-[#242142] dark:text-[#C5B8FF]">
            <Icon name="shield-check" size={18} />
          </Box>
          <Box>
            <Box className="text-[13px] font-semibold text-[#14121F] dark:text-[#F2F2F8]">
              {t('help.stillNeedHelp')}
            </Box>
            <Box className="mt-[4px] text-[12px] text-[#6B6B78] dark:text-[#9698AE]">
              {t('help.versionNote', { version })}
            </Box>
          </Box>
        </Row>
        <Button variant="primary" onClick={handleSendReport} disabled={exporting} className="gap-[8px]">
          <Icon name="send" size={14} />
          {exporting ? t('help.sendingReport') : t('help.sendReport')}
        </Button>
      </Card>

      {/* Topic Article Dialog */}
      <Dialog open={activeTopic !== null} onOpenChange={(open) => !open && handleCloseTopic()}>
        <DialogContent>
          {activeTopic && (
            <>
              <DialogHeader>
                <Row className="items-center gap-[10px]">
                  <Box className="grid h-[32px] w-[32px] flex-none place-items-center rounded-[9px] bg-[#F1EEFF] text-[#5B3FD9] dark:bg-[#242142] dark:text-[#C5B8FF]">
                    <Icon name={getHelpTopicIcon(activeTopic.id)} size={16} />
                  </Box>
                  <DialogTitle>{t(activeTopic.titleKey)}</DialogTitle>
                </Row>
                <DialogDescription>{t(activeTopic.descKey)}</DialogDescription>
              </DialogHeader>
              <Stack className="mt-[14px] gap-[10px]">
                {activeTopic.body[lang].map((paragraph, idx) => (
                  <Text
                    key={idx}
                    as="p"
                    className="m-0 text-[13px] leading-relaxed text-[#14121F] dark:text-[#F2F2F8]"
                  >
                    {paragraph}
                  </Text>
                ))}
              </Stack>
              <DialogFooter>
                <Button variant="primary" onClick={handleCloseTopic}>
                  {t('help.close')}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </Stack>
  );
}
