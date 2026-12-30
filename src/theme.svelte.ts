import { MediaQuery } from 'svelte/reactivity';

const key = 'cfmail:theme';
const systemDark = new MediaQuery('(prefers-color-scheme: dark)');
type Theme = 'system' | 'light' | 'dark';

function parse(value: string | null | undefined): Theme {
  return value === 'light' || value === 'dark' ? value : 'system';
}

let preference = $state(parse(document.documentElement.dataset.theme));

export const theme = {
  get preference() {
    return preference;
  },
  get dark() {
    return preference === 'system' ? systemDark.current : preference === 'dark';
  },
  select(value: Theme) {
    preference = value;
    try {
      if (value === 'system') localStorage.removeItem(key);
      else localStorage.setItem(key, value);
    } catch {
      // The selected theme still applies until the page is closed.
    }
  },
  sync(event: StorageEvent) {
    if (event.key === key || event.key === null) preference = parse(event.newValue);
  },
};
