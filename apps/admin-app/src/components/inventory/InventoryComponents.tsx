import { Pressable, Text, View } from 'react-native';
import {
  AlertCircle,
  Boxes,
  CheckCircle2,
  PackagePlus,
  RefreshCw,
} from 'lucide-react-native';

import { Badge, Button, StatTile } from '@appmayda/shared/components/ui';
import type {
  InventoryDemandOrder,
  InventoryReconciliationLine,
  InventoryReconciliationSummary,
  Product,
  StockMovement,
} from '@appmayda/shared/admin';
import {
  buildRestockPurchaseSuggestions,
  getInventoryRisk,
} from '@appmayda/shared/admin';
import { styles } from '../../styles/adminStyles';
import { formatOrderDate } from '../orders/orderPresentation';

export function StockMovementsPanel({ movements }: { movements: StockMovement[] }) {
  return (
    <View style={styles.analyticsPanel}>
      <View style={styles.analyticsHeader}>
        <View>
          <Text style={styles.controlKicker}>Inventario</Text>
          <Text style={styles.controlTitle}>Ultimos movimientos</Text>
        </View>
        <Boxes color="#0f766e" size={22} strokeWidth={2.4} />
      </View>

      {movements.length === 0 ? (
        <Text style={styles.emptyInlineText}>Aun no hay movimientos de stock.</Text>
      ) : (
        movements.map((movement) => (
          <View key={movement.id} style={styles.movementLine}>
            <View style={styles.movementQuantityBox}>
              <Text style={styles.movementQuantity}>{movement.quantity > 0 ? `+${movement.quantity}` : movement.quantity}</Text>
            </View>
            <View style={styles.movementCopy}>
              <Text numberOfLines={1} style={styles.movementProduct}>
                {movement.productName}
              </Text>
              <Text numberOfLines={1} style={styles.movementReason}>
                {movement.reason} · {formatOrderDate(movement.createdAt)}
              </Text>
            </View>
            <Text style={styles.movementStock}>{movement.nextStock}</Text>
          </View>
        ))
      )}
    </View>
  );
}

export function LowStockPanel({ onGoProducts, products }: { onGoProducts: () => void; products: Product[] }) {
  const riskCount = products.filter((product) => getInventoryRisk(product).level === 'risk').length;
  const belowMinimumCount = products.length - riskCount;

  return (
    <View style={[styles.stockPanel, products.length === 0 && styles.stockPanelOk]}>
      <View style={styles.stockPanelHeader}>
        <View style={styles.stockPanelIcon}>
          {products.length > 0 ? <AlertCircle color="#b42318" size={20} /> : <CheckCircle2 color="#0f766e" size={20} />}
        </View>
        <View style={styles.stockPanelCopy}>
          <Text style={styles.stockPanelTitle}>
            {products.length > 0 ? 'Riesgo de quiebre' : 'Inventario saludable'}
          </Text>
          <Text style={styles.stockPanelText}>
            {products.length > 0
              ? `${belowMinimumCount} bajo minimo y ${riskCount} acercandose al quiebre.`
              : 'No hay productos activos en riesgo de quiebre.'}
          </Text>
        </View>
        {products.length > 0 ? (
          <Pressable style={styles.stockPanelButton} onPress={onGoProducts}>
            <Text style={styles.stockPanelButtonText}>Revisar</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

export function RestockPurchaseListPanel({
  orders = [],
  products,
}: {
  orders?: InventoryDemandOrder[];
  products: Product[];
}) {
  const suggestions = buildRestockPurchaseSuggestions(products, orders).slice(0, 8);

  if (suggestions.length === 0) {
    return null;
  }

  return (
    <View style={styles.restockPanel}>
      <View style={styles.analyticsHeader}>
        <View>
          <Text style={styles.controlKicker}>Reposicion</Text>
          <Text style={styles.controlTitle}>Lista sugerida de compra</Text>
        </View>
        <PackagePlus color="#b45309" size={22} strokeWidth={2.5} />
      </View>
      {suggestions.map((suggestion) => {
        const product = suggestion.product;

        return (
          <View key={`restock-${product.id}`} style={styles.restockLine}>
            <View style={styles.restockCopy}>
              <Text numberOfLines={1} style={styles.restockName}>
                {product.name}
              </Text>
              <Text style={styles.restockMeta}>
                {suggestion.risk.label} · stock {product.stock} · min. {product.minStock ?? 5} · ventas recientes{' '}
                {suggestion.recentSoldQuantity ?? product.soldCount ?? 0}
              </Text>
            </View>
            <View style={styles.restockQtyBox}>
              <Text style={styles.restockQty}>+{suggestion.suggestedQuantity}</Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}

export function InventoryAlert({
  products,
  riskProducts = products,
}: {
  products: Product[];
  riskProducts?: Product[];
}) {
  const visibleProducts = riskProducts.length > 0 ? riskProducts : products;
  const riskOnlyCount = visibleProducts.filter((product) => getInventoryRisk(product).level === 'risk').length;

  if (visibleProducts.length === 0) {
    return (
      <View style={styles.inventoryOk}>
        <CheckCircle2 color="#0f766e" size={18} />
        <Text style={styles.inventoryOkText}>Inventario sin alertas criticas.</Text>
      </View>
    );
  }

  return (
    <View style={styles.inventoryAlert}>
      <AlertCircle color="#b42318" size={18} />
      <Text style={styles.inventoryAlertText}>
        {visibleProducts.length} productos necesitan reposicion; {riskOnlyCount} estan en riesgo antes del minimo.
      </Text>
    </View>
  );
}

const reconciliationIssueLabels: Record<NonNullable<InventoryReconciliationLine['issue']>, string> = {
  missing_remote: 'No existe en Supabase',
  movement_mismatch: 'Difiere de movimientos',
  pending_sync: 'Pendiente de sincronizar',
  remote_mismatch: 'Difiere de Supabase',
};

export function InventoryReconciliationPanel({
  isRefreshing,
  lines,
  onRefresh,
  remoteSnapshotCount,
  summary,
}: {
  isRefreshing: boolean;
  lines: InventoryReconciliationLine[];
  onRefresh: () => void;
  remoteSnapshotCount: number;
  summary: InventoryReconciliationSummary;
}) {
  const issueLines = lines.filter((line) => line.issue).slice(0, 5);

  return (
    <View testID="admin-inventory-reconciliation-panel" style={styles.reconciliationPanel}>
      <View style={styles.analyticsHeader}>
        <View>
          <Text style={styles.controlKicker}>Conciliacion</Text>
          <Text style={styles.controlTitle}>Stock local, Supabase y movimientos</Text>
        </View>
        <Button
          icon={<RefreshCw color="#0f172a" size={14} strokeWidth={2.6} />}
          label={isRefreshing ? 'Revisando' : 'Revisar'}
          disabled={isRefreshing}
          variant="secondary"
          onPress={onRefresh}
        />
      </View>

      <View style={styles.reconciliationStats}>
        <StatTile
          icon={<CheckCircle2 color="#0f766e" size={16} strokeWidth={2.6} />}
          label="OK"
          value={String(summary.okCount)}
        />
        <StatTile
          icon={<AlertCircle color="#b42318" size={16} strokeWidth={2.6} />}
          label="Diferencias"
          value={String(summary.issueCount)}
        />
        <StatTile
          icon={<RefreshCw color="#b45309" size={16} strokeWidth={2.6} />}
          label="Outbox"
          value={String(summary.pendingSyncCount)}
        />
      </View>

      <Text style={styles.reconciliationMeta}>
        Snapshot remoto: {remoteSnapshotCount > 0 ? `${remoteSnapshotCount} productos` : 'sin conexion o no revisado'}
      </Text>

      {issueLines.length === 0 ? (
        <Text style={styles.emptyInlineText}>No hay diferencias visibles en la conciliacion actual.</Text>
      ) : (
        <View style={styles.reconciliationList}>
          {issueLines.map((line) => (
            <View key={`reconciliation-${line.productId}`} style={styles.reconciliationLine}>
              <View style={styles.reconciliationCopy}>
                <Text numberOfLines={1} style={styles.reconciliationName}>
                  {line.name}
                </Text>
                <Text style={styles.reconciliationDetail}>
                  Local {line.localStock} · Supabase {line.remoteStock ?? '-'} · movimiento {line.lastMovementStock ?? '-'}
                </Text>
              </View>
              <Badge label={reconciliationIssueLabels[line.issue ?? 'pending_sync']} tone={line.issue === 'pending_sync' ? 'yellow' : 'red'} />
            </View>
          ))}
        </View>
      )}
    </View>
  );
}
