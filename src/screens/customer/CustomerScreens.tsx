import type { ReactNode } from 'react';

export type CustomerScreen = 'catalog' | 'cart' | 'checkout' | 'orders' | 'success';

type CustomerScreenRenderers = Record<CustomerScreen, () => ReactNode>;

export function CustomerScreens({
  renderers,
  screen,
}: {
  renderers: CustomerScreenRenderers;
  screen: CustomerScreen;
}) {
  return <>{renderers[screen]()}</>;
}
