// Helper formatting utilities for Inventory and Field Visits (Strictly English digits 0-9)

export const formatNumber = (num: number, decimals = 1): string => {
  return new Intl.NumberFormat('en-US', {
    maximumFractionDigits: decimals,
  }).format(num);
};

export const formatWeight = (kg: number): { text: string; tons: number; kg: number } => {
  const tons = kg / 1000;
  if (kg >= 1000) {
    return {
      text: `${formatNumber(tons, 2)} طن (${formatNumber(kg, 0)} كغم)`,
      tons,
      kg,
    };
  }
  return {
    text: `${formatNumber(kg, 2)} كغم`,
    tons,
    kg,
  };
};

export const formatDate = (dateString: string): string => {
  try {
    const date = new Date(dateString);
    return date.toLocaleDateString('ar-IQ-u-nu-latn', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  } catch {
    return dateString;
  }
};

export const getTodayLocalYYYYMMDD = (now: Date = new Date()): string => {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

