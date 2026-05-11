const pad = (value: number): string => (value < 10 ? `0${value}` : `${value}`);

export const getLocalDateKey = (date: Date = new Date()): string => {
  const year = date.getFullYear();
  const month = pad(date.getMonth() + 1);
  const day = pad(date.getDate());
  return `${year}-${month}-${day}`;
};

export const getYesterdayLocalDateKey = (date: Date = new Date()): string => {
  const prior = new Date(date);
  prior.setDate(prior.getDate() - 1);
  return getLocalDateKey(prior);
};
