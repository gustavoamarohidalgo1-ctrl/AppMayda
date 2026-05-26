export type ParseJsonResult<Value> =
  | {
      ok: true;
      value: Value;
    }
  | {
      error: unknown;
      ok: false;
      value: Value;
    };

export const parseJsonValue = <Value>(rawValue: string | null | undefined, fallbackValue: Value): ParseJsonResult<Value> => {
  if (!rawValue) {
    return {
      ok: true,
      value: fallbackValue,
    };
  }

  try {
    return {
      ok: true,
      value: JSON.parse(rawValue) as Value,
    };
  } catch (error) {
    return {
      error,
      ok: false,
      value: fallbackValue,
    };
  }
};
