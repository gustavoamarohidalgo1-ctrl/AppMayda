import { CheckoutScreen, type CheckoutScreenProps } from '../../screens/customer/CheckoutScreen';
import { hasCheckoutErrors } from '@appmayda/shared/customer';

type CheckoutDerivedProps = Pick<CheckoutScreenProps, 'canPlaceOrder' | 'checkoutReadyCount'>;

export type CheckoutContainerProps = Omit<CheckoutScreenProps, keyof CheckoutDerivedProps>;

export function CheckoutContainer(props: CheckoutContainerProps) {
  const derivedProps: CheckoutDerivedProps = {
    canPlaceOrder: props.cartItems.length > 0 && !hasCheckoutErrors(props.checkoutErrors),
    checkoutReadyCount: props.checkoutReadinessItems.filter((item) => item.ready).length,
  };

  return <CheckoutScreen {...props} {...derivedProps} />;
}
