export const hm = (min: number) => (min < 60 ? `${min}m` : `${Math.floor(min / 60)}h ${min % 60}m`);
export const spell = (day: string, options: Intl.DateTimeFormatOptions) => new Date(`${day}T00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", ...options });
