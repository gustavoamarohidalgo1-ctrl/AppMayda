import { useMemo, useState, type Dispatch, type SetStateAction } from 'react';
import { Alert, Pressable, ScrollView, Share, Text, TextInput, View } from 'react-native';
import {
  BadgeCheck,
  Minus,
  Plus,
  ReceiptText,
  ScanBarcode,
  Search,
  Share2,
  ShoppingCart,
  Trash2,
} from 'lucide-react-native';

import {
  AdminMetricGrid,
  addPosCartLine,
  calculatePosTotals,
  completeAndPersistPosQuickSale,
  createEmptyPosQuickSaleDraft,
  createPosReceiptText,
  findProductByBarcode,
  formatCurrency,
  isAdminRemoteFeatureEnabled,
  updatePosCartLineQuantity,
  type AdminOrder,
  type AuditEvent,
  type AdminRemoteConfig,
  type CashShift,
  type PaymentMethod,
  type PosQuickSaleDraft,
  type PosQuickSaleReceipt,
  type Product,
  type StockMovement,
} from '@appmayda/shared/admin';
import { styles } from '../styles/adminStyles';

type PosModuleProps = {
  activeCashShift?: CashShift;
  canSell: boolean;
  cashierEmail?: string;
  currentStoreId: string;
  orders: AdminOrder[];
  products: Product[];
  remoteConfig: AdminRemoteConfig;
  setOrders: Dispatch<SetStateAction<AdminOrder[]>>;
  setProducts: Dispatch<SetStateAction<Product[]>>;
  setStockMovements: Dispatch<SetStateAction<StockMovement[]>>;
  onRecordAudit: (
    action: string,
    entityType: 'order',
    entityId: string,
    detail: string,
    riskLevel?: AuditEvent['riskLevel'],
    metadata?: AuditEvent['metadata'],
  ) => Promise<void>;
};

const paymentMethods: PaymentMethod[] = ['Efectivo', 'Yape', 'Plin'];

export function PosModule({
  activeCashShift,
  canSell,
  cashierEmail,
  currentStoreId,
  orders,
  products,
  remoteConfig,
  setOrders,
  setProducts,
  setStockMovements,
  onRecordAudit,
}: PosModuleProps) {
  const [draft, setDraft] = useState<PosQuickSaleDraft>(() => createEmptyPosQuickSaleDraft(currentStoreId));
  const [searchTerm, setSearchTerm] = useState('');
  const [scanValue, setScanValue] = useState('');
  const [isCompleting, setIsCompleting] = useState(false);
  const [lastReceipt, setLastReceipt] = useState<PosQuickSaleReceipt | null>(null);
  const totals = calculatePosTotals(draft);
  const posEnabled = isAdminRemoteFeatureEnabled(remoteConfig, 'pos_quick_sale');
  const barcodeEnabled = isAdminRemoteFeatureEnabled(remoteConfig, 'barcode_scanning');
  const cashShiftRequired = remoteConfig.cashRules.requireOpenShiftForPos;
  const canComplete = canSell && posEnabled && (!cashShiftRequired || Boolean(activeCashShift));
  const searchableProducts = useMemo(
    () =>
      products.filter((product) =>
        product.active &&
        !product.archivedAt &&
        product.stock > 0 &&
        (product.name.toLowerCase().includes(searchTerm.trim().toLowerCase()) ||
          product.barcode?.includes(searchTerm.trim())),
      ).slice(0, 10),
    [products, searchTerm],
  );

  const addProduct = (product: Product) => {
    try {
      setDraft((current) => ({
        ...current,
        cart: addPosCartLine({ cart: current.cart, product }),
        storeId: currentStoreId,
      }));
      setSearchTerm('');
    } catch {
      Alert.alert('Producto no disponible', 'Este producto no se puede vender desde POS ahora.');
    }
  };

  const scanBarcode = () => {
    if (!barcodeEnabled) {
      Alert.alert('Escaneo desactivado', 'Activa barcode_scanning desde configuracion remota.');
      return;
    }

    const product = findProductByBarcode(products, scanValue);

    if (!product) {
      Alert.alert('Codigo no encontrado', 'Revisa el codigo o asignalo en la ficha del producto.');
      return;
    }

    addProduct(product);
    setScanValue('');
  };

  const updateLineQuantity = (productId: string, quantity: number) => {
    setDraft((current) => ({
      ...current,
      cart: updatePosCartLineQuantity({ cart: current.cart, productId, quantity }),
    }));
  };

  const completeSale = async () => {
    if (!canComplete || isCompleting) {
      Alert.alert(
        'POS bloqueado',
        !canSell
          ? 'Tu rol no puede registrar ventas rapidas.'
          : !posEnabled
            ? 'La venta rapida esta apagada en configuracion remota.'
            : 'Abre un turno de caja antes de vender por mostrador.',
      );
      return;
    }

    setIsCompleting(true);

    try {
      const result = await completeAndPersistPosQuickSale({
        cashierEmail: cashierEmail ?? 'admin-local',
        draft: {
          ...draft,
          amountReceived: draft.paymentMethod === 'Efectivo' ? draft.amountReceived : totals.total,
          storeId: currentStoreId,
        },
        orders,
        products,
      });

      setProducts(result.nextProducts);
      setOrders((current) => [result.order, ...current.filter((order) => order.id !== result.order.id)]);
      setStockMovements((current) => [...result.stockMovements, ...current].slice(0, 80));
      setDraft(createEmptyPosQuickSaleDraft(currentStoreId));
      setLastReceipt(result.receipt);
      await onRecordAudit(
        'pos_quick_sale_completed',
        'order',
        result.order.id,
        `${result.order.items.length} producto(s) por ${formatCurrency(result.order.total)}`,
        'normal',
        {
          cashier_email: cashierEmail ?? 'admin-local',
          ledger_entries: result.ledgerEntries.length,
          payment_method: result.order.paymentMethod,
          storeId: currentStoreId,
        },
      );
    } catch (error) {
      Alert.alert('No se pudo completar venta', error instanceof Error ? error.message : 'Revisa stock y pago.');
    } finally {
      setIsCompleting(false);
    }
  };

  const shareReceipt = async () => {
    if (!lastReceipt) {
      return;
    }

    await Share.share({
      message: createPosReceiptText(lastReceipt),
      title: `Comprobante ${lastReceipt.receiptNumber}`,
    }).catch(() => undefined);
  };

  return (
    <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
      <View style={styles.heroPanel}>
        <View style={styles.heroCopy}>
          <Text style={styles.heroKicker}>Venta rapida</Text>
          <Text style={styles.heroTitle}>POS mostrador</Text>
          <Text style={styles.heroSubtitle}>Busca, escanea, cobra y descuenta stock en una sola operacion.</Text>
        </View>
        <View style={styles.heroIcon}>
          <ShoppingCart color="#ffffff" size={28} strokeWidth={2.5} />
        </View>
      </View>

      <View style={styles.analyticsPanel} testID="admin-pos-module">
        <View style={styles.analyticsHeader}>
          <View>
            <Text style={styles.controlKicker}>Cobro</Text>
            <Text style={styles.controlTitle}>Carrito POS</Text>
          </View>
          <ReceiptText color={canComplete ? '#0f766e' : '#b45309'} size={22} strokeWidth={2.5} />
        </View>

        <AdminMetricGrid
          items={[
            { icon: <ShoppingCart color="#2563eb" size={20} />, label: 'Items', value: String(totals.itemCount) },
            { icon: <ReceiptText color="#0f766e" size={20} />, label: 'Subtotal', value: formatCurrency(totals.subtotal) },
            { icon: <BadgeCheck color="#b45309" size={20} />, label: 'Total', value: formatCurrency(totals.total) },
          ]}
        />

        {!canComplete ? (
          <Text style={styles.emptyInlineText}>
            {!canSell
              ? 'Tu rol no puede vender por POS.'
              : !posEnabled
                ? 'POS apagado desde configuracion remota.'
                : 'Abre caja para habilitar venta rapida.'}
          </Text>
        ) : null}

        <View style={styles.diagnosticsList}>
          {draft.cart.map((line) => (
            <View key={line.productId} style={styles.reportLine}>
              <View style={styles.reportCopy}>
                <Text numberOfLines={1} style={styles.reportName}>{line.productName}</Text>
                <Text style={styles.reportMeta}>{formatCurrency(line.unitPrice)} · stock {line.stockAvailable}</Text>
              </View>
              <View style={styles.productActions}>
                <Pressable style={styles.secondaryAction} onPress={() => updateLineQuantity(line.productId, line.quantity - 1)}>
                  {line.quantity === 1 ? <Trash2 color="#0f172a" size={15} /> : <Minus color="#0f172a" size={15} />}
                </Pressable>
                <Text style={styles.stockValue}>{line.quantity}</Text>
                <Pressable style={styles.secondaryAction} onPress={() => updateLineQuantity(line.productId, line.quantity + 1)}>
                  <Plus color="#0f172a" size={15} />
                </Pressable>
              </View>
            </View>
          ))}
          {draft.cart.length === 0 ? (
            <Text style={styles.emptyInlineText}>Agrega productos por busqueda o codigo de barras.</Text>
          ) : null}
        </View>
      </View>

      <View style={styles.analyticsPanel}>
        <View style={styles.analyticsHeader}>
          <View>
            <Text style={styles.controlKicker}>Escaneo</Text>
            <Text style={styles.controlTitle}>Codigo de barras</Text>
          </View>
          <ScanBarcode color="#0f172a" size={22} strokeWidth={2.5} />
        </View>
        <View style={styles.productActions}>
          <TextInput
            keyboardType="number-pad"
            placeholder="Escanea o escribe codigo"
            placeholderTextColor="#94a3b8"
            style={[styles.adminInput, { flex: 1 }]}
            value={scanValue}
            onChangeText={setScanValue}
            onSubmitEditing={scanBarcode}
          />
          <Pressable style={styles.secondaryAction} onPress={scanBarcode}>
            <ScanBarcode color="#0f172a" size={15} />
            <Text style={styles.secondaryActionText}>Agregar</Text>
          </Pressable>
        </View>
      </View>

      <View style={styles.analyticsPanel}>
        <View style={styles.analyticsHeader}>
          <View>
            <Text style={styles.controlKicker}>Catalogo</Text>
            <Text style={styles.controlTitle}>Buscar producto</Text>
          </View>
          <Search color="#0f172a" size={22} strokeWidth={2.5} />
        </View>
        <TextInput
          placeholder="Nombre o codigo"
          placeholderTextColor="#94a3b8"
          style={styles.adminInput}
          value={searchTerm}
          onChangeText={setSearchTerm}
        />
        <View style={styles.diagnosticsList}>
          {searchableProducts.map((product) => (
            <View key={product.id} style={styles.reportLine}>
              <View style={styles.reportCopy}>
                <Text numberOfLines={1} style={styles.reportName}>{product.name}</Text>
                <Text style={styles.reportMeta}>
                  {formatCurrency(product.price)} · stock {product.stock}{product.barcode ? ` · ${product.barcode}` : ''}
                </Text>
              </View>
              <Pressable style={styles.secondaryAction} onPress={() => addProduct(product)}>
                <Plus color="#0f172a" size={15} />
                <Text style={styles.secondaryActionText}>Agregar</Text>
              </Pressable>
            </View>
          ))}
        </View>
      </View>

      <View style={styles.analyticsPanel}>
        <View style={styles.analyticsHeader}>
          <View>
            <Text style={styles.controlKicker}>Pago</Text>
            <Text style={styles.controlTitle}>Metodo y comprobante</Text>
          </View>
          <BadgeCheck color="#0f766e" size={22} strokeWidth={2.5} />
        </View>
        <View style={styles.productActions}>
          {paymentMethods.map((method) => (
            <Pressable
              key={method}
              style={[styles.secondaryAction, draft.paymentMethod === method && styles.visibilityOptionActive]}
              onPress={() => setDraft((current) => ({ ...current, paymentMethod: method }))}
            >
              <Text style={styles.secondaryActionText}>{method}</Text>
            </Pressable>
          ))}
        </View>
        {draft.paymentMethod === 'Efectivo' ? (
          <TextInput
            keyboardType="decimal-pad"
            placeholder="Efectivo recibido"
            placeholderTextColor="#94a3b8"
            style={styles.adminInput}
            value={draft.amountReceived ? String(draft.amountReceived) : ''}
            onChangeText={(value) => setDraft((current) => ({ ...current, amountReceived: Number(value) || 0 }))}
          />
        ) : null}
        <TextInput
          keyboardType="decimal-pad"
          placeholder="Descuento"
          placeholderTextColor="#94a3b8"
          style={styles.adminInput}
          value={draft.discount ? String(draft.discount) : ''}
          onChangeText={(value) => setDraft((current) => ({ ...current, discount: Number(value) || 0 }))}
        />
        <Pressable
          disabled={!canComplete || isCompleting || draft.cart.length === 0}
          style={[
            styles.primaryButton,
            (!canComplete || isCompleting || draft.cart.length === 0) && styles.primaryButtonDisabled,
          ]}
          onPress={completeSale}
        >
          <BadgeCheck color="#ffffff" size={18} strokeWidth={2.7} />
          <Text style={styles.primaryButtonText}>
            {isCompleting ? 'Cobrando...' : `Cobrar ${formatCurrency(totals.total)}`}
          </Text>
        </Pressable>
      </View>

      {lastReceipt ? (
        <View style={styles.analyticsPanel}>
          <View style={styles.analyticsHeader}>
            <View>
              <Text style={styles.controlKicker}>Ultima venta</Text>
              <Text style={styles.controlTitle}>{lastReceipt.receiptNumber}</Text>
            </View>
            <Pressable style={styles.secondaryAction} onPress={shareReceipt}>
              <Share2 color="#0f172a" size={15} />
              <Text style={styles.secondaryActionText}>Compartir</Text>
            </Pressable>
          </View>
          <Text style={styles.reportMeta}>{createPosReceiptText(lastReceipt)}</Text>
        </View>
      ) : null}
    </ScrollView>
  );
}
