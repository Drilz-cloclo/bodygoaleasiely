// Rappels locaux via l'API Notification du navigateur.
// Limite assumée : sans service worker ni serveur de push, les rappels ne s'affichent
// que lorsque l'application est ouverte (onglet actif ou en arrière-plan).

export interface ReminderSettings {
  enabled: boolean;
  time: string; // "HH:MM"
  lastShown?: string; // YYYY-MM-DD
}

const key = (userId: string) => `bge.reminders.${userId}`;

export function readReminders(userId: string): ReminderSettings {
  if (typeof window === "undefined") return { enabled: false, time: "19:00" };
  try {
    const raw = localStorage.getItem(key(userId));
    if (raw) return { enabled: false, time: "19:00", ...JSON.parse(raw) };
  } catch {
    /* valeur corrompue : on repart des valeurs par défaut */
  }
  return { enabled: false, time: "19:00" };
}

export function writeReminders(userId: string, s: ReminderSettings) {
  localStorage.setItem(key(userId), JSON.stringify(s));
}

export function notificationsSupported() {
  return typeof window !== "undefined" && "Notification" in window;
}

/** Faut-il afficher le rappel maintenant ? (heure atteinte, pas encore montré aujourd'hui) */
export function reminderDue(s: ReminderSettings, now: Date, today: string): boolean {
  if (!s.enabled || s.lastShown === today) return false;
  const [h, m] = s.time.split(":").map(Number);
  return now.getHours() * 60 + now.getMinutes() >= h * 60 + m;
}
