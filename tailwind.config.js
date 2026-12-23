/** Le classi di Tailwind parlano solo la lingua dei token Material 3 (src/styles): niente colori, raggi o misure di testo fuori scala. */
const role = (name) => [name, `var(--md-sys-color-${name})`]
const type = (name, line, tracking, weight = '400') => [name, [`var(--md-sys-typescale-${name})`, { lineHeight: line, letterSpacing: tracking, fontWeight: weight }]]
const corner = (name) => `var(--md-sys-shape-corner-${name})`

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    // classi di finestra M3: compact < 600, medium 600, expanded 840, large 1200
    screens: { md: '600px', lg: '840px', xl: '1200px' },
    colors: {
      transparent: 'transparent', current: 'currentColor',
      ...Object.fromEntries([
        'primary', 'on-primary', 'primary-container', 'on-primary-container', 'secondary', 'on-secondary', 'secondary-container', 'on-secondary-container',
        'tertiary', 'on-tertiary', 'tertiary-container', 'on-tertiary-container', 'error', 'on-error', 'error-container', 'on-error-container',
        'success', 'on-success', 'success-container', 'on-success-container',
        'surface', 'surface-dim', 'surface-bright', 'surface-container-lowest', 'surface-container-low', 'surface-container', 'surface-container-high', 'surface-container-highest',
        'on-surface', 'on-surface-variant', 'outline', 'outline-variant', 'inverse-surface', 'inverse-on-surface', 'inverse-primary', 'scrim',
      ].map(role)),
    },
    fontSize: Object.fromEntries([
      type('display-large', '4rem', '-0.25px'), type('display-medium', '3.25rem', '0'), type('display-small', '2.75rem', '0'),
      type('headline-large', '2.5rem', '0'), type('headline-medium', '2.25rem', '0'), type('headline-small', '2rem', '0'),
      type('title-large', '1.75rem', '0'), type('title-medium', '1.5rem', '0.15px', '500'), type('title-small', '1.25rem', '0.1px', '500'),
      type('body-large', '1.5rem', '0.5px'), type('body-medium', '1.25rem', '0.25px'), type('body-small', '1rem', '0.4px'),
      type('label-large', '1.25rem', '0.1px', '500'), type('label-medium', '1rem', '0.5px', '500'), type('label-small', '1rem', '0.5px', '500'),
    ]),
    borderRadius: {
      none: corner('none'), xs: corner('extra-small'), sm: corner('small'), md: corner('medium'), lg: corner('large'), 'lg-inc': corner('large-increased'),
      xl: corner('extra-large'), 'xl-inc': corner('extra-large-increased'), xxl: corner('extra-extra-large'), full: corner('full'),
    },
    boxShadow: { none: 'none', 1: 'var(--md-sys-elevation-level1)', 2: 'var(--md-sys-elevation-level2)', 3: 'var(--md-sys-elevation-level3)' },
    extend: { fontFamily: { sans: 'var(--md-ref-typeface)' } },
  },
  plugins: [],
}
