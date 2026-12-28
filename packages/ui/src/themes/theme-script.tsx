// Server-safe: render inside <head> before stylesheets.
import {
  type ContrastPreference,
  type CookieNames,
  type ModePreference,
  themeScript,
} from './config.ts';

export function ThemeScript(props: {
  cookies?: Partial<CookieNames>;
  defaultMode?: ModePreference;
  defaultContrast?: ContrastPreference;
  nonce?: string;
}) {
  return <script nonce={props.nonce} dangerouslySetInnerHTML={{ __html: themeScript(props) }} />;
}
