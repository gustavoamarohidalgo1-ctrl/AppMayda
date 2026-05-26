import { AppBadge, type AppBadgeTone } from './AppBadge';

export type BadgeTone = AppBadgeTone;

export function Badge({
  label,
  tone = 'neutral',
}: {
  label: string;
  tone?: BadgeTone;
}) {
  return <AppBadge label={label} tone={tone} />;
}
