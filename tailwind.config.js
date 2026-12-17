const token = (name) => `rgb(var(--${name}) / <alpha-value>)`

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: token('bg'), surface: token('surface'), ink: token('ink'), muted: token('muted'), line: token('line'),
        brand: token('brand'), onbrand: token('onbrand'), badge: token('badge'),
        inc: token('inc'), exp: token('exp'), trf: token('trf'),
      },
      // Stili di testo di iOS (Dynamic Type, dimensione predefinita «Large»): le classi di Tailwind puntano alle misure Apple
      fontSize: {
        xs: ['12px', '16px'],   // Caption 1
        sm: ['15px', '20px'],   // Subheadline
        base: ['17px', '22px'], // Body / Headline
        lg: ['20px', '25px'],   // Title 3
        xl: ['22px', '28px'],   // Title 2
        '2xl': ['28px', '34px'], // Title 1
        '3xl': ['34px', '41px'], // Large Title
      },
      fontFamily: {
        // San Francisco (testo di sistema Apple) dove c'è; altrove il font di sistema più vicino
        sans: ['-apple-system', 'BlinkMacSystemFont', 'SF Pro Text', 'SF Pro', 'system-ui', 'Segoe UI', 'Roboto', 'Helvetica Neue', 'Arial', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
