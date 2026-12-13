/** @type {import('tailwindcss').Config} */

// Cores tiradas do logótipo do ISPEKA:
//  - primary: verde das folhas de louro (#3e753e)
//  - accent:  laranja da faixa "ISPEKA" (#f74503)
//  - sand:    creme/areia do livro e das folhas (fundos suaves)
const primary = {
  50: '#f1f7f0',
  100: '#ddecda',
  200: '#bcd9b6',
  300: '#91bf89',
  400: '#64a05c',
  500: '#3e753e',
  600: '#336234',
  700: '#2a502b',
  800: '#224024',
  900: '#1b331d',
  950: '#0e1d10'
};

const accent = {
  50: '#fff4ed',
  100: '#ffe4d4',
  200: '#ffc5a6',
  300: '#ff9b6b',
  400: '#fb6a2f',
  500: '#f04a0a',
  600: '#d63d05',
  700: '#b12f07',
  800: '#8d290d',
  900: '#72240e'
};

export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        primary,
        accent,
        // "secondary" mantido por compatibilidade (botões .btn-secondary existentes)
        secondary: accent,
        sand: {
          50: '#fbfaf5',
          100: '#f6f3e6',
          200: '#ece5cb',
          300: '#dccfa2'
        }
      },
      fontFamily: {
        sans: ['Inter', 'Segoe UI', 'Roboto', 'Helvetica Neue', 'Arial', 'sans-serif']
      },
      boxShadow: {
        card: '0 1px 2px rgba(16, 24, 16, 0.04), 0 1px 3px rgba(16, 24, 16, 0.06)',
        'card-hover': '0 4px 12px rgba(16, 24, 16, 0.08)'
      }
    }
  },
  plugins: []
};
