import { StyleSheet } from 'react-native';

import { commonStyles } from './commonStyles';
import { dashboardStyles } from './dashboardStyles';
import { inventoryStyles } from './inventoryStyles';
import { modalsStyles } from './modalsStyles';
import { ordersStyles } from './ordersStyles';
import { productsStyles } from './productsStyles';
import { purchasesStyles } from './purchasesStyles';

export const styles = StyleSheet.create({
  ...commonStyles,
  ...dashboardStyles,
  ...inventoryStyles,
  ...ordersStyles,
  ...productsStyles,
  ...purchasesStyles,
  ...modalsStyles,
});

export type AdminStyles = typeof styles;
