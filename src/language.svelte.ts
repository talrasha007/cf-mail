import { matchLanguage, type Language } from '../shared/locale.ts';
import { messages } from './messages.ts';

const key = 'cfmail:language';
type Preference = Language | 'system';

function parse(value: string | null): Preference {
  return value === 'zh' || value === 'en' ? value : 'system';
}

function detect() {
  return matchLanguage(navigator.languages?.length ? navigator.languages : [navigator.language || '']);
}

let preference = $state<Preference>('system');
try {
  preference = parse(localStorage.getItem(key));
} catch {
  // Use the browser language if preferences cannot be read.
}
let system = $state(detect());
const current = $derived(preference === 'system' ? system : preference);

export const language = {
  get current() {
    return current;
  },
  get preference() {
    return preference;
  },
  get messages() {
    return messages[current];
  },
  select(value: string) {
    preference = parse(value);
    try {
      if (preference === 'system') localStorage.removeItem(key);
      else localStorage.setItem(key, preference);
    } catch {
      // The selection still applies to the current page.
    }
  },
  sync(event: StorageEvent) {
    if (event.key === key || event.key === null) preference = parse(event.newValue);
  },
  detect() {
    system = detect();
  },
};
