import * as React from 'react';
import { withTranslation, type WithTranslation } from 'react-i18next';
import { Box, Button, Card, Heading, Text } from '@/ui';

interface ErrorBoundaryState {
  hasError: boolean;
}

class ErrorBoundaryInner extends React.Component<
  { children: React.ReactNode } & WithTranslation,
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      const { t } = this.props;
      return (
        <Box className="grid h-full w-full place-items-center bg-[#F4F4F6] p-[24px] dark:bg-[#0E1018]">
          <Card className="max-w-[420px] items-center gap-[12px] text-center">
            <Heading level={3}>{t('error.boundaryTitle')}</Heading>
            <Text as="p" className="m-0 text-[12px] text-[#6B6B78] dark:text-[#9698AE]">
              {t('error.boundaryDesc')}
            </Text>
            <Button onClick={() => window.location.reload()}>{t('error.reload')}</Button>
          </Card>
        </Box>
      );
    }

    return this.props.children;
  }
}

export const ErrorBoundary = withTranslation()(ErrorBoundaryInner);
