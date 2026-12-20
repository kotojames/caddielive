/** @type {import('tailwindcss').Config} */
export default {
  content: [
    './index.html',
    './src/**/*.{js,ts,jsx,tsx}',
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Calibri', 'Nunito', 'system-ui', 'sans-serif'],
      },
      colors: {
        green: {
          900: '#1a4731',
          800: '#1e5a3d',
          700: '#237049',
        },
        gold: {
          500: '#c9a84c',
          400: '#d4b96a',
          300: '#dfcb88',
        }
      }
    },
  },
  plugins: [],
}
