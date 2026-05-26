export const BUSINESS_NAME = 'Tienda Mayda';
export const STORE_AREA = 'Atencion local y pedidos por delivery';
export const DELIVERY_PROMISE = '30-45 min';
export const STORE_HOURS = 'Lunes a sabado, 8:00 a.m. - 9:00 p.m.';
export const PICKUP_LABEL = 'Recojo sin costo en tienda';

export const STORE_SCHEDULE = {
  closeHour: 21,
  openDayIndexes: [1, 2, 3, 4, 5, 6],
  openHour: 8,
};

const DAY_LABELS = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];

const formatScheduleHour = (hour: number) => {
  const normalizedHour = ((hour % 24) + 24) % 24;
  const displayHour = normalizedHour % 12 === 0 ? 12 : normalizedHour % 12;
  const suffix = normalizedHour < 12 ? 'a.m.' : 'p.m.';

  return `${displayHour}:00 ${suffix}`;
};

const getNextWorkingDay = (currentDayIndex: number) => {
  for (let offset = 1; offset <= 7; offset += 1) {
    const nextDayIndex = (currentDayIndex + offset) % 7;

    if (STORE_SCHEDULE.openDayIndexes.includes(nextDayIndex)) {
      return { dayIndex: nextDayIndex, offset };
    }
  }

  return null;
};

export type DeliveryZone = {
  id: string;
  label: string;
  fee: number;
  hint: string;
  minFreeDelivery?: number;
};

export const DELIVERY_ZONES: DeliveryZone[] = [
  {
    id: 'near',
    label: 'Zona cercana',
    fee: 3,
    hint: 'Hasta 10 min de la tienda',
    minFreeDelivery: 70,
  },
  {
    id: 'standard',
    label: 'Zona estandar',
    fee: 5,
    hint: 'Barrios cercanos y avenidas principales',
    minFreeDelivery: 95,
  },
  {
    id: 'extended',
    label: 'Zona extendida',
    fee: 8,
    hint: 'Coordinar cobertura antes de enviar',
    minFreeDelivery: 140,
  },
];

export const DEFAULT_DELIVERY_ZONE_ID = DELIVERY_ZONES[1]?.id ?? 'standard';

export const getDeliveryZoneById = (zoneId: string) => {
  return DELIVERY_ZONES.find((zone) => zone.id === zoneId) ?? DELIVERY_ZONES[0];
};

export const calculateDeliveryFee = (zoneId: string, subtotal: number) => {
  const zone = getDeliveryZoneById(zoneId);

  if (!zone) {
    return 0;
  }

  if (zone.minFreeDelivery && subtotal >= zone.minFreeDelivery) {
    return 0;
  }

  return zone.fee;
};

export const getStoreOpenState = (now = new Date()) => {
  const day = now.getDay();
  const hour = now.getHours() + now.getMinutes() / 60;
  const isWorkingDay = STORE_SCHEDULE.openDayIndexes.includes(day);
  const isOpen = isWorkingDay && hour >= STORE_SCHEDULE.openHour && hour < STORE_SCHEDULE.closeHour;
  const opensAt = formatScheduleHour(STORE_SCHEDULE.openHour);
  const closesAt = formatScheduleHour(STORE_SCHEDULE.closeHour);
  let detail = STORE_HOURS;

  if (isOpen) {
    detail = `Cierra hoy a las ${closesAt}`;
  } else if (isWorkingDay && hour < STORE_SCHEDULE.openHour) {
    detail = `Abre hoy a las ${opensAt}`;
  } else {
    const nextWorkingDay = getNextWorkingDay(day);

    if (nextWorkingDay) {
      const nextDayLabel =
        nextWorkingDay.offset === 1 ? 'manana' : `el ${DAY_LABELS[nextWorkingDay.dayIndex]}`;
      detail = `Abre ${nextDayLabel} a las ${opensAt}`;
    }
  }

  return {
    detail,
    hint: STORE_HOURS,
    isOpen,
    label: isOpen ? 'Abierto ahora' : 'Cerrado ahora',
  };
};

declare const process: {
  env?: {
    EXPO_PUBLIC_BUSINESS_EMAIL?: string;
    EXPO_PUBLIC_BUSINESS_WHATSAPP?: string;
  };
};

// Coloca el numero de WhatsApp de la tienda con codigo de pais, por ejemplo: 51987654321.
// Si queda vacio, la app abrira WhatsApp para elegir contacto manualmente.
export const BUSINESS_WHATSAPP = process.env?.EXPO_PUBLIC_BUSINESS_WHATSAPP?.trim() ?? '';
export const BUSINESS_SUPPORT_EMAIL = process.env?.EXPO_PUBLIC_BUSINESS_EMAIL?.trim() ?? '';
