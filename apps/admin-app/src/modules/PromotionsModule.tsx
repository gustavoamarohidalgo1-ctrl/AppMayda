import type { ComponentProps, ComponentType, Dispatch, ReactNode, SetStateAction } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { MessageCircle, Plus, Tag, Trash2 } from 'lucide-react-native';

import type { Category, CustomerCrmTag, CustomerMarketingSummary, Product, WeeklyMarketingCalendarItem } from '@appmayda/shared/admin';
import { formatCurrency } from '@appmayda/shared/admin';
import { getCustomerCrmTagLabel } from '@appmayda/shared/admin';
import type { PromoCombo, PromotionSettings } from '@appmayda/shared/catalog';
import type { AdminStyles, CategoryDraft, ComboDraft } from '../types/admin';

type AdminFieldComponent = ComponentType<ComponentProps<typeof TextInput> & { label: string }>;

export type PromotionsModuleProps = {
  AdminField: AdminFieldComponent;
  adminCategories: Category[];
  canManagePromotions: boolean;
  categoryDraft: CategoryDraft;
  comboDraft: ComboDraft;
  customerMarketingSummaries: CustomerMarketingSummary[];
  EmptyAdminState: ComponentType<{ text: string; title: string }>;
  loading: ReactNode;
  openSegmentCampaign: (segment: CustomerCrmTag) => void;
  products: Product[];
  promotions: PromotionSettings | null;
  removeCategory: (categoryId: string) => void;
  removeCombo: (comboId: string) => void;
  saveCategoryDraft: () => void;
  saveComboDraft: () => void;
  setCategoryDraft: Dispatch<SetStateAction<CategoryDraft>>;
  setComboDraft: Dispatch<SetStateAction<ComboDraft>>;
  styles: AdminStyles;
  toggleComboActive: (comboId: string) => void;
  toggleComboProduct: (productId: string) => void;
  togglePromotionProduct: (field: 'featuredProductIds' | 'offerProductIds', productId: string) => void;
  toggleWeeklyCampaignActive: (campaignId: string) => void;
  updateCouponField: (field: keyof PromotionSettings['coupon'], value: string | boolean) => void;
  updateInactivePromotionField: (
    field: keyof PromotionSettings['inactiveCustomerPromotion'],
    value: string | boolean,
  ) => void;
  updateOfferScheduleField: (
    field: keyof PromotionSettings['offerSchedule'],
    value: string | boolean,
  ) => void;
  updatePromotionField: (field: 'bannerTitle' | 'bannerText', value: string) => void;
  updateWhatsappTemplate: (segment: CustomerCrmTag, value: string) => void;
  weeklyMarketingCalendar: WeeklyMarketingCalendarItem[];
};

export function PromotionsModule({
  AdminField,
  adminCategories,
  canManagePromotions,
  categoryDraft,
  comboDraft,
  customerMarketingSummaries,
  EmptyAdminState,
  loading,
  openSegmentCampaign,
  products,
  promotions,
  removeCategory,
  removeCombo,
  saveCategoryDraft,
  saveComboDraft,
  setCategoryDraft,
  setComboDraft,
  styles,
  toggleComboActive,
  toggleComboProduct,
  togglePromotionProduct,
  toggleWeeklyCampaignActive,
  updateCouponField,
  updateInactivePromotionField,
  updateOfferScheduleField,
  updatePromotionField,
  updateWhatsappTemplate,
  weeklyMarketingCalendar,
}: PromotionsModuleProps) {
  if (!canManagePromotions) {
    return <EmptyAdminState title="Acceso limitado" text="Solo el dueno puede gestionar promociones." />;
  }

  if (!promotions) {
    return loading;
  }

  return (
    <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
      <View style={styles.sectionHeader}>
        <View>
          <Text style={styles.sectionTitle}>Promos</Text>
          <Text style={styles.sectionCaption}>Banners, cupones, ofertas y combos</Text>
        </View>
        <Tag color="#0f766e" size={22} strokeWidth={2.5} />
      </View>

      <View style={styles.analyticsPanel}>
        <View style={styles.analyticsHeader}>
          <View>
            <Text style={styles.controlKicker}>Banner de inicio</Text>
            <Text style={styles.controlTitle}>Mensaje comercial</Text>
          </View>
        </View>
        <AdminField label="Titulo" value={promotions.bannerTitle} onChangeText={(value) => updatePromotionField('bannerTitle', value)} />
        <AdminField
          label="Texto"
          multiline
          value={promotions.bannerText}
          onChangeText={(value) => updatePromotionField('bannerText', value)}
        />
      </View>

      <View style={styles.analyticsPanel}>
        <View style={styles.analyticsHeader}>
          <View>
            <Text style={styles.controlKicker}>Cupon</Text>
            <Text style={styles.controlTitle}>Descuento por monto minimo</Text>
          </View>
          <Pressable
            style={[styles.statusMiniButton, promotions.coupon.active && styles.statusMiniButtonActive]}
            onPress={() => updateCouponField('active', !promotions.coupon.active)}
          >
            <Text style={[styles.statusMiniButtonText, promotions.coupon.active && styles.statusMiniButtonTextActive]}>
              {promotions.coupon.active ? 'Activo' : 'Pausado'}
            </Text>
          </Pressable>
        </View>
        <View style={styles.twoColumns}>
          <AdminField label="Codigo" value={promotions.coupon.code} onChangeText={(value) => updateCouponField('code', value)} />
          <AdminField
            keyboardType="decimal-pad"
            label="Descuento"
            value={String(promotions.coupon.discountAmount)}
            onChangeText={(value) => updateCouponField('discountAmount', value)}
          />
        </View>
        <AdminField
          keyboardType="decimal-pad"
          label="Monto minimo"
          value={String(promotions.coupon.minAmount)}
          onChangeText={(value) => updateCouponField('minAmount', value)}
        />
      </View>

      <View style={styles.analyticsPanel}>
        <View style={styles.analyticsHeader}>
          <View>
            <Text style={styles.controlKicker}>Campana</Text>
            <Text style={styles.controlTitle}>Programacion de ofertas</Text>
          </View>
          <Pressable
            style={[styles.statusMiniButton, promotions.offerSchedule.active && styles.statusMiniButtonActive]}
            onPress={() => updateOfferScheduleField('active', !promotions.offerSchedule.active)}
          >
            <Text style={[styles.statusMiniButtonText, promotions.offerSchedule.active && styles.statusMiniButtonTextActive]}>
              {promotions.offerSchedule.active ? 'Activa' : 'Pausada'}
            </Text>
          </Pressable>
        </View>
        <AdminField
          label="Nombre de campana"
          value={promotions.offerSchedule.label}
          onChangeText={(value) => updateOfferScheduleField('label', value)}
        />
        <View style={styles.twoColumns}>
          <AdminField
            label="Inicio AAAA-MM-DD"
            placeholder="2026-05-20"
            value={promotions.offerSchedule.startDate}
            onChangeText={(value) => updateOfferScheduleField('startDate', value)}
          />
          <AdminField
            label="Fin AAAA-MM-DD"
            placeholder="2026-05-31"
            value={promotions.offerSchedule.endDate}
            onChangeText={(value) => updateOfferScheduleField('endDate', value)}
          />
        </View>
        <Text style={styles.scheduleHint}>Deja una fecha vacia si la campana no tiene limite.</Text>
      </View>

      <MarketingSegmentsPanel
        summaries={customerMarketingSummaries}
        styles={styles}
        onOpenSegmentCampaign={openSegmentCampaign}
      />

      <View style={styles.analyticsPanel}>
        <View style={styles.analyticsHeader}>
          <View>
            <Text style={styles.controlKicker}>WhatsApp</Text>
            <Text style={styles.controlTitle}>Plantillas por segmento</Text>
          </View>
        </View>
        {customerMarketingSummaries.map((summary) => (
          <AdminField
            key={`template-${summary.segment}`}
            label={getCustomerCrmTagLabel(summary.segment)}
            multiline
            value={promotions.whatsappTemplates[summary.segment]}
            onChangeText={(value) => updateWhatsappTemplate(summary.segment, value)}
          />
        ))}
        <Text style={styles.scheduleHint}>
          Variables: {'{nombre}'}, {'{negocio}'}, {'{producto}'} y {'{cuponTexto}'}.
        </Text>
      </View>

      <View style={styles.analyticsPanel}>
        <View style={styles.analyticsHeader}>
          <View>
            <Text style={styles.controlKicker}>Inactivos</Text>
            <Text style={styles.controlTitle}>Promocion automatica</Text>
          </View>
          <Pressable
            style={[styles.statusMiniButton, promotions.inactiveCustomerPromotion.active && styles.statusMiniButtonActive]}
            onPress={() => updateInactivePromotionField('active', !promotions.inactiveCustomerPromotion.active)}
          >
            <Text style={[styles.statusMiniButtonText, promotions.inactiveCustomerPromotion.active && styles.statusMiniButtonTextActive]}>
              {promotions.inactiveCustomerPromotion.active ? 'Activa' : 'Pausada'}
            </Text>
          </Pressable>
        </View>
        <AdminField
          keyboardType="number-pad"
          label="Dias sin comprar"
          value={String(promotions.inactiveCustomerPromotion.minDaysInactive)}
          onChangeText={(value) => updateInactivePromotionField('minDaysInactive', value)}
        />
        <Text style={styles.scheduleHint}>
          Cuando un cliente queda inactivo, su plantilla incluye automaticamente el cupon vigente {promotions.coupon.active ? promotions.coupon.code : 'si hay uno activo'}.
        </Text>
      </View>

      <WeeklyMarketingCalendarPanel
        campaigns={weeklyMarketingCalendar}
        styles={styles}
        onToggleCampaign={toggleWeeklyCampaignActive}
      />

      <PromoProductTogglePanel
        products={products}
        selectedIds={promotions.featuredProductIds}
        styles={styles}
        title="Productos destacados"
        onToggle={(productId) => togglePromotionProduct('featuredProductIds', productId)}
      />

      <PromoProductTogglePanel
        products={products}
        selectedIds={promotions.offerProductIds}
        styles={styles}
        title="Ofertas activas"
        onToggle={(productId) => togglePromotionProduct('offerProductIds', productId)}
      />

      <ComboBuilderPanel
        AdminField={AdminField}
        comboDraft={comboDraft}
        combos={promotions.combos}
        products={products}
        styles={styles}
        onChangeDraft={setComboDraft}
        onRemoveCombo={removeCombo}
        onSaveCombo={saveComboDraft}
        onToggleCombo={toggleComboActive}
        onToggleProduct={toggleComboProduct}
      />

      <CategoryManagerPanel
        AdminField={AdminField}
        categoryDraft={categoryDraft}
        categories={adminCategories}
        styles={styles}
        onChangeDraft={setCategoryDraft}
        onRemoveCategory={removeCategory}
        onSaveCategory={saveCategoryDraft}
      />
    </ScrollView>
  );
}

function MarketingSegmentsPanel({
  onOpenSegmentCampaign,
  styles,
  summaries,
}: {
  summaries: CustomerMarketingSummary[];
  styles: AdminStyles;
  onOpenSegmentCampaign: (segment: CustomerCrmTag) => void;
}) {
  const formatPercent = (value: number) => `${Math.round(value * 100)}%`;

  return (
    <View style={styles.analyticsPanel}>
      <View style={styles.analyticsHeader}>
        <View>
          <Text style={styles.controlKicker}>Marketing</Text>
          <Text style={styles.controlTitle}>Campanas por segmento</Text>
        </View>
      </View>
      {summaries.map((summary) => (
        <View key={`marketing-${summary.segment}`} style={styles.reportLine}>
          <View style={styles.reportCopy}>
            <Text style={styles.reportName}>{summary.label}</Text>
            <Text style={styles.reportMeta}>
              {summary.customerCount} clientes · {summary.campaignEligibleCount} candidatos · {summary.recoveredCount} recuperados
            </Text>
            <Text style={styles.reportMeta}>
              Contactados {summary.contactedCount} · recuperacion {formatPercent(summary.recoveryRate)}
            </Text>
          </View>
          <Pressable style={styles.notificationActionButton} onPress={() => onOpenSegmentCampaign(summary.segment)}>
            <MessageCircle color="#0f766e" size={14} strokeWidth={2.5} />
            <Text style={styles.notificationActionText}>WhatsApp</Text>
          </Pressable>
        </View>
      ))}
    </View>
  );
}

function WeeklyMarketingCalendarPanel({
  campaigns,
  onToggleCampaign,
  styles,
}: {
  campaigns: WeeklyMarketingCalendarItem[];
  styles: AdminStyles;
  onToggleCampaign: (campaignId: string) => void;
}) {
  return (
    <View style={styles.analyticsPanel}>
      <View style={styles.analyticsHeader}>
        <View>
          <Text style={styles.controlKicker}>Calendario</Text>
          <Text style={styles.controlTitle}>Campanas semanales</Text>
        </View>
      </View>
      {campaigns.map((campaign) => (
        <View key={campaign.id} style={styles.calendarLine}>
          <View style={styles.reportCopy}>
            <Text style={styles.calendarDay}>{campaign.dayLabel} · {campaign.title}</Text>
            <Text style={styles.calendarCount}>
              {getCustomerCrmTagLabel(campaign.segment)} · {campaign.targetCount} candidatos
            </Text>
          </View>
          <Pressable
            style={[styles.statusMiniButton, campaign.active && styles.statusMiniButtonActive]}
            onPress={() => onToggleCampaign(campaign.id)}
          >
            <Text style={[styles.statusMiniButtonText, campaign.active && styles.statusMiniButtonTextActive]}>
              {campaign.active ? 'Activa' : 'Pausada'}
            </Text>
          </Pressable>
        </View>
      ))}
    </View>
  );
}

function PromoProductTogglePanel({
  onToggle,
  products,
  selectedIds,
  styles,
  title,
}: {
  title: string;
  products: Product[];
  selectedIds: string[];
  styles: AdminStyles;
  onToggle: (productId: string) => void;
}) {
  return (
    <View style={styles.analyticsPanel}>
      <View style={styles.analyticsHeader}>
        <View>
          <Text style={styles.controlKicker}>Promociones</Text>
          <Text style={styles.controlTitle}>{title}</Text>
        </View>
        <Text style={styles.panelCount}>{selectedIds.length}</Text>
      </View>
      <View style={styles.promoToggleGrid}>
        {products.slice(0, 12).map((product) => {
          const isSelected = selectedIds.includes(product.id);

          return (
            <Pressable
              key={`${title}-${product.id}`}
              style={[styles.promoToggle, isSelected && styles.promoToggleActive]}
              onPress={() => onToggle(product.id)}
            >
              <Text numberOfLines={1} style={[styles.promoToggleText, isSelected && styles.promoToggleTextActive]}>
                {product.name}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function ComboBuilderPanel({
  AdminField,
  comboDraft,
  combos,
  onChangeDraft,
  onRemoveCombo,
  onSaveCombo,
  onToggleCombo,
  onToggleProduct,
  products,
  styles,
}: {
  AdminField: AdminFieldComponent;
  comboDraft: ComboDraft;
  combos: PromoCombo[];
  products: Product[];
  styles: AdminStyles;
  onChangeDraft: (draft: ComboDraft) => void;
  onRemoveCombo: (comboId: string) => void;
  onSaveCombo: () => void;
  onToggleCombo: (comboId: string) => void;
  onToggleProduct: (productId: string) => void;
}) {
  return (
    <View style={styles.analyticsPanel}>
      <View style={styles.analyticsHeader}>
        <View>
          <Text style={styles.controlKicker}>Combos</Text>
          <Text style={styles.controlTitle}>Crear paquete de productos</Text>
        </View>
      </View>
      <AdminField
        label="Nombre del combo"
        value={comboDraft.name}
        onChangeText={(value) => onChangeDraft({ ...comboDraft, name: value })}
      />
      <AdminField
        keyboardType="decimal-pad"
        label="Precio del combo"
        value={comboDraft.price}
        onChangeText={(value) => onChangeDraft({ ...comboDraft, price: value })}
      />
      <View style={styles.promoToggleGrid}>
        {products.slice(0, 12).map((product) => {
          const isSelected = comboDraft.productIds.includes(product.id);

          return (
            <Pressable
              key={`combo-draft-${product.id}`}
              style={[styles.promoToggle, isSelected && styles.promoToggleActive]}
              onPress={() => onToggleProduct(product.id)}
            >
              <Text numberOfLines={1} style={[styles.promoToggleText, isSelected && styles.promoToggleTextActive]}>
                {product.name}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <Pressable style={styles.primaryButton} onPress={onSaveCombo}>
        <Plus color="#ffffff" size={18} strokeWidth={2.6} />
        <Text style={styles.primaryButtonText}>Guardar combo</Text>
      </Pressable>

      {combos.map((combo) => (
        <View key={combo.id} style={styles.comboAdminLine}>
          <View style={styles.comboAdminCopy}>
            <Text style={styles.comboAdminName}>{combo.name}</Text>
            <Text style={styles.comboAdminText}>
              {formatCurrency(combo.price)} · {combo.productIds.length} productos
            </Text>
          </View>
          <Pressable style={styles.secondaryAction} onPress={() => onToggleCombo(combo.id)}>
            <Text style={styles.secondaryActionText}>{combo.active ? 'Pausar' : 'Activar'}</Text>
          </Pressable>
          <Pressable style={styles.dangerAction} onPress={() => onRemoveCombo(combo.id)}>
            <Trash2 color="#b42318" size={15} />
          </Pressable>
        </View>
      ))}
    </View>
  );
}

function CategoryManagerPanel({
  AdminField,
  categories,
  categoryDraft,
  onChangeDraft,
  onRemoveCategory,
  onSaveCategory,
  styles,
}: {
  AdminField: AdminFieldComponent;
  categories: Category[];
  categoryDraft: CategoryDraft;
  styles: AdminStyles;
  onChangeDraft: (draft: CategoryDraft) => void;
  onRemoveCategory: (categoryId: string) => void;
  onSaveCategory: () => void;
}) {
  return (
    <View style={styles.analyticsPanel}>
      <View style={styles.analyticsHeader}>
        <View>
          <Text style={styles.controlKicker}>Categorias</Text>
          <Text style={styles.controlTitle}>Gestion del catalogo</Text>
        </View>
      </View>
      <View style={styles.twoColumns}>
        <AdminField
          label="Nombre"
          value={categoryDraft.name}
          onChangeText={(value) => onChangeDraft({ ...categoryDraft, name: value })}
        />
        <AdminField
          label="Color"
          value={categoryDraft.accent}
          onChangeText={(value) => onChangeDraft({ ...categoryDraft, accent: value })}
        />
      </View>
      <Pressable style={styles.primaryButton} onPress={onSaveCategory}>
        <Plus color="#ffffff" size={18} strokeWidth={2.6} />
        <Text style={styles.primaryButtonText}>Crear categoria</Text>
      </Pressable>
      <View style={styles.categoryAdminList}>
        {categories.map((category) => (
          <View key={category.id} style={styles.categoryAdminLine}>
            <View style={[styles.categoryDot, { backgroundColor: category.accent }]} />
            <Text style={styles.categoryAdminName}>{category.name}</Text>
            {category.id !== 'all' ? (
              <Pressable style={styles.dangerMiniButton} onPress={() => onRemoveCategory(category.id)}>
                <Trash2 color="#b42318" size={14} />
              </Pressable>
            ) : null}
          </View>
        ))}
      </View>
    </View>
  );
}
