import { Clock3, Download, Plus, ReceiptText } from 'lucide-react-native';
import type { ComponentType } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';

import { Button } from '@appmayda/shared/components/ui';
import type { CashClosure } from '@appmayda/shared/admin';
import type { AccountingMonthlyReport, OperatingExpense, OperatingExpenseDraft } from '@appmayda/shared/admin';
import type { CashShift } from '@appmayda/shared/admin';
import type { PaymentMethod } from '@appmayda/shared/admin';
import { formatCurrency, operatingExpenseCategories, operatingExpenseCategoryLabels } from '@appmayda/shared/admin';
import type { AdminStyles } from '../types/admin';

type CashCloseStats = {
  byPayment: Array<{ method: PaymentMethod; total: number }>;
  cancelledCount: number;
  expenseTotal: number;
  netExpectedTotal: number;
  paidTotal: number;
  pendingCashCount: number;
  pendingCashTotal: number;
  totalOrders: number;
  totalSales: number;
};

type ControlItemProps = {
  label: string;
  tone: 'blue' | 'dark' | 'green' | 'red';
  value: string;
};

export type CashClosePanelProps = {
  activeShift?: CashShift;
  accountingMonthlyReport: AccountingMonthlyReport;
  canManageCash: boolean;
  closurePreview: CashClosure;
  closures: CashClosure[];
  ControlItem: ComponentType<ControlItemProps>;
  countDraft: Record<PaymentMethod, string>;
  differenceReason: string;
  expenseDraft: OperatingExpenseDraft;
  expenses: OperatingExpense[];
  isClosing: boolean;
  isSavingExpense: boolean;
  isOpeningShift: boolean;
  note: string;
  onChangeCounted: (method: PaymentMethod, value: string) => void;
  onChangeDifferenceReason: (value: string) => void;
  onChangeExpenseDraft: <Field extends keyof OperatingExpenseDraft>(field: Field, value: OperatingExpenseDraft[Field]) => void;
  onChangeNote: (value: string) => void;
  onChangeOpeningNote: (value: string) => void;
  onCloseDay: () => void;
  onExportAccounting: () => void;
  onExportClosures: () => void;
  onOpenShift: () => void;
  onSaveExpense: () => void;
  openingNote: string;
  shifts: CashShift[];
  stats: CashCloseStats;
  styles: AdminStyles;
};

const formatCashClosureDate = (value: string) => {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return 'Fecha no disponible';
  }

  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const hour = String(date.getHours()).padStart(2, '0');
  const minute = String(date.getMinutes()).padStart(2, '0');

  return `${day}/${month} ${hour}:${minute}`;
};

export function CashClosePanel({
  activeShift,
  accountingMonthlyReport,
  canManageCash,
  closurePreview,
  closures,
  ControlItem,
  countDraft,
  differenceReason,
  expenseDraft,
  expenses,
  isClosing,
  isSavingExpense,
  isOpeningShift,
  note,
  onChangeCounted,
  onChangeDifferenceReason,
  onChangeExpenseDraft,
  onChangeNote,
  onChangeOpeningNote,
  onCloseDay,
  onExportAccounting,
  onExportClosures,
  onOpenShift,
  onSaveExpense,
  openingNote,
  shifts,
  stats,
  styles,
}: CashClosePanelProps) {
  const needsDifferenceReason = Math.abs(closurePreview.difference) >= 0.01;

  return (
    <View style={styles.cashClosePanel}>
      <View style={styles.analyticsHeader}>
        <View>
          <Text style={styles.controlKicker}>Cierre diario</Text>
          <Text style={styles.controlTitle}>Caja de hoy</Text>
        </View>
        <ReceiptText color="#0f766e" size={22} strokeWidth={2.5} />
      </View>

      <View style={styles.cashShiftBox}>
        <View style={styles.cashShiftHeader}>
          <View>
            <Text style={styles.controlKicker}>Turno</Text>
            <Text style={styles.cashHistoryDate}>
              {activeShift ? `Abierto ${formatCashClosureDate(activeShift.openedAt)}` : 'Sin turno abierto'}
            </Text>
          </View>
          <Text style={activeShift ? styles.cashShiftBadgeOpen : styles.cashShiftBadgeClosed}>
            {activeShift ? 'Abierto' : 'Cerrado'}
          </Text>
        </View>
        <Text style={styles.cashCloseHint}>
          {activeShift
            ? `Apertura: ${activeShift.openedBy}${activeShift.openingNote ? ` · ${activeShift.openingNote}` : ''}`
            : canManageCash
              ? 'Abre turno antes de contar caja y cerrar ventas del dia.'
              : 'Caja en modo lectura para tu rol.'}
        </Text>
        {!activeShift && canManageCash ? (
          <>
            <TextInput
              placeholder="Nota de apertura"
              placeholderTextColor="#94a3b8"
              style={styles.cashCloseNoteInput}
              value={openingNote}
              onChangeText={onChangeOpeningNote}
            />
            <Button
              icon={<Clock3 color="#ffffff" size={16} strokeWidth={2.6} />}
              label={isOpeningShift ? 'Abriendo turno...' : 'Abrir turno'}
              disabled={isOpeningShift}
              style={styles.cashCloseButton}
              onPress={onOpenShift}
            />
          </>
        ) : null}
      </View>

      <View style={styles.cashCloseGrid}>
        <ControlItem label="Ventas netas" value={formatCurrency(stats.totalSales)} tone="green" />
        <ControlItem label="Gastos hoy" value={formatCurrency(stats.expenseTotal)} tone="red" />
        <ControlItem label="Esperado neto" value={formatCurrency(stats.netExpectedTotal)} tone="blue" />
        <ControlItem label="Cobrado/seguro" value={formatCurrency(stats.paidTotal)} tone="blue" />
        <ControlItem label="Efectivo pendiente" value={formatCurrency(stats.pendingCashTotal)} tone="red" />
        <ControlItem label="Cancelados" value={String(stats.cancelledCount)} tone="dark" />
      </View>

      <View style={styles.cashExpenseBox}>
        <View style={styles.analyticsHeader}>
          <View>
            <Text style={styles.controlKicker}>Gastos diarios</Text>
            <Text style={styles.controlTitle}>Movilidad, bolsas, servicios y sueldos</Text>
          </View>
        </View>
        <View style={styles.promoToggleGrid}>
          {operatingExpenseCategories.map((category) => {
            const isSelected = expenseDraft.category === category;

            return (
              <Pressable
                key={category}
                style={[styles.promoToggle, isSelected && styles.promoToggleActive]}
                disabled={!canManageCash}
                onPress={() => onChangeExpenseDraft('category', category)}
              >
                <Text style={[styles.promoToggleText, isSelected && styles.promoToggleTextActive]}>
                  {operatingExpenseCategoryLabels[category]}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <View style={styles.promoToggleGrid}>
          {(['Efectivo', 'Yape', 'Plin'] as PaymentMethod[]).map((method) => {
            const isSelected = expenseDraft.paymentMethod === method;

            return (
              <Pressable
                key={`expense-method-${method}`}
                style={[styles.promoToggle, isSelected && styles.promoToggleActive]}
                disabled={!canManageCash}
                onPress={() => onChangeExpenseDraft('paymentMethod', method)}
              >
                <Text style={[styles.promoToggleText, isSelected && styles.promoToggleTextActive]}>{method}</Text>
              </Pressable>
            );
          })}
        </View>
        <View style={styles.twoColumns}>
          <TextInput
            keyboardType="decimal-pad"
            editable={canManageCash}
            placeholder="Monto"
            placeholderTextColor="#94a3b8"
            style={styles.cashCountInput}
            value={expenseDraft.amount}
            onChangeText={(value) => onChangeExpenseDraft('amount', value)}
          />
          <TextInput
            editable={canManageCash}
            placeholder="Nota"
            placeholderTextColor="#94a3b8"
            style={styles.cashCountInput}
            value={expenseDraft.note}
            onChangeText={(value) => onChangeExpenseDraft('note', value)}
          />
        </View>
        <Button
          icon={<Plus color="#ffffff" size={16} strokeWidth={2.6} />}
          label={isSavingExpense ? 'Guardando gasto...' : 'Registrar gasto'}
          disabled={!canManageCash || isSavingExpense}
          style={styles.cashCloseButton}
          onPress={onSaveExpense}
        />
        <View style={styles.cashCloseLines}>
          {expenses.slice(0, 5).map((expense) => (
            <View key={expense.id} style={styles.cashCloseLine}>
              <View>
                <Text style={styles.cashCloseMethod}>{operatingExpenseCategoryLabels[expense.category]} · {expense.paymentMethod}</Text>
                <Text style={styles.cashCloseHint}>{expense.note || expense.paidBy || 'Gasto operativo'}</Text>
              </View>
              <Text style={styles.cashCloseAmount}>{formatCurrency(expense.amount)}</Text>
            </View>
          ))}
          {expenses.length === 0 ? (
            <Text style={styles.cashCloseHint}>Aun no hay gastos registrados hoy.</Text>
          ) : null}
        </View>
      </View>

      <View style={styles.cashExpenseBox}>
        <View style={styles.analyticsHeader}>
          <View>
            <Text style={styles.controlKicker}>Contabilidad mensual</Text>
            <Text style={styles.controlTitle}>Utilidad bruta vs neta</Text>
          </View>
        </View>
        <View style={styles.cashCloseGrid}>
          <ControlItem label="Ventas" value={formatCurrency(accountingMonthlyReport.sales)} tone="green" />
          <ControlItem label="Compras" value={formatCurrency(accountingMonthlyReport.paidPurchases)} tone="dark" />
          <ControlItem label="Gastos" value={formatCurrency(accountingMonthlyReport.operatingExpenses)} tone="red" />
          <ControlItem label="Utilidad neta" value={formatCurrency(accountingMonthlyReport.netProfit)} tone={accountingMonthlyReport.netProfit >= 0 ? 'green' : 'red'} />
        </View>
      </View>

      <View style={styles.cashCloseLines}>
        {stats.byPayment.map((payment) => (
          <View key={payment.method} style={styles.cashCloseLine}>
            <Text style={styles.cashCloseMethod}>{payment.method}</Text>
            <Text style={styles.cashCloseAmount}>{formatCurrency(payment.total)}</Text>
          </View>
        ))}
      </View>
      <Text style={styles.cashCloseHint}>
        {stats.totalOrders} pedidos hoy · {stats.pendingCashCount} efectivo por cobrar · snapshot{' '}
        {closurePreview.snapshot?.orders.length ?? 0} pedidos
      </Text>

      <View style={styles.cashCountGrid}>
        {closurePreview.payments.map((payment) => (
          <View key={payment.method} style={styles.cashCountLine}>
            <View style={styles.cashCountCopy}>
              <Text style={styles.cashCountMethod}>{payment.method}</Text>
              <Text style={styles.cashCountExpected}>Esperado {formatCurrency(payment.expectedTotal)}</Text>
            </View>
            <TextInput
              keyboardType="decimal-pad"
              editable={canManageCash}
              placeholder="0.00"
              placeholderTextColor="#94a3b8"
              style={styles.cashCountInput}
              value={countDraft[payment.method]}
              onChangeText={(value) => onChangeCounted(payment.method, value)}
            />
          </View>
        ))}
      </View>

      <View style={styles.cashCloseGrid}>
        <ControlItem label="Contado real" value={formatCurrency(closurePreview.countedTotal)} tone="blue" />
        <ControlItem
          label="Diferencia"
          value={formatCurrency(closurePreview.difference)}
          tone={closurePreview.difference === 0 ? 'green' : 'red'}
        />
      </View>

      <TextInput
        multiline
        editable={canManageCash}
        placeholder="Observaciones del cierre"
        placeholderTextColor="#94a3b8"
        style={styles.cashCloseNoteInput}
        value={note}
        onChangeText={onChangeNote}
      />

      {needsDifferenceReason ? (
        <TextInput
          multiline
          editable={canManageCash}
          placeholder="Motivo obligatorio de la diferencia"
          placeholderTextColor="#94a3b8"
          style={[styles.cashCloseNoteInput, styles.cashDifferenceReasonInput]}
          value={differenceReason}
          onChangeText={onChangeDifferenceReason}
        />
      ) : null}

      <View style={styles.cashCloseActions}>
        <Button
          icon={<ReceiptText color="#ffffff" size={16} strokeWidth={2.6} />}
          label={isClosing ? 'Guardando cierre...' : 'Guardar cierre diario'}
          disabled={!canManageCash || isClosing || !activeShift || (needsDifferenceReason && !differenceReason.trim())}
          style={styles.cashCloseButton}
          onPress={onCloseDay}
        />
        <Button
          icon={<Download color="#0f172a" size={16} strokeWidth={2.6} />}
          label="Exportar cierres"
          style={styles.cashCloseButton}
          variant="secondary"
          onPress={onExportClosures}
        />
        <Button
          icon={<Download color="#0f172a" size={16} strokeWidth={2.6} />}
          label="Export contable"
          style={styles.cashCloseButton}
          variant="secondary"
          onPress={onExportAccounting}
        />
      </View>

      <View style={styles.cashHistoryList}>
        {closures.slice(0, 3).map((closure) => (
          <View key={closure.id} style={styles.cashHistoryLine}>
            <View>
              <Text style={styles.cashHistoryDate}>{closure.businessDate}</Text>
              <Text style={styles.cashHistoryMeta}>
                {formatCurrency(closure.countedTotal)} contado · dif. {formatCurrency(closure.difference)} ·{' '}
                {formatCurrency(closure.expenseTotal ?? closure.snapshot?.summary.expenseTotal ?? 0)} gastos · {closure.snapshot?.orders.length ?? 0} pedidos
              </Text>
              <Text style={styles.cashHistoryMeta}>
                {closure.openedBy ?? 'Apertura sin usuario'} {'->'} {closure.closedBy ?? 'cierre local'}
              </Text>
            </View>
            <Text style={styles.cashCloseAmount}>{formatCashClosureDate(closure.closedAt)}</Text>
          </View>
        ))}
        {closures.length === 0 ? (
          <Text style={styles.cashCloseHint}>Aun no hay cierres guardados.</Text>
        ) : null}
        {shifts.filter((shift) => shift.status === 'closed').slice(0, 2).map((shift) => (
          <Text key={shift.id} style={styles.cashCloseHint}>
            Turno {shift.businessDate}: {shift.openedBy} {'->'} {shift.closedBy ?? 'pendiente'}
          </Text>
        ))}
      </View>
    </View>
  );
}
