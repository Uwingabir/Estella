/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        espresso: {
          950: "#1B0B05",
          900: "#261008",
          800: "#3A1A0E",
          700: "#542817",
          600: "#6F3A24",
          500: "#8C5238",
        },
        gold: {
          50: "#FEFBF2",
          100: "#FDF3D7",
          200: "#F9E2A5",
          300: "#F3CB6E",
          400: "#E8B443",
          500: "#D49B2A",
          600: "#B67D1B",
          700: "#8F5E14",
        },
        cream: {
          50: "#FFFDFA",
          100: "#FBF7F0",
          200: "#F5ECE0",
          300: "#EADBC8",
          400: "#D9C3A8",
        },
      },
      fontFamily: {
        serif: ['"Playfair Display"', "Georgia", "serif"],
        sans: ['"Plus Jakarta Sans"', "system-ui", "sans-serif"],
      },
      boxShadow: {
        soft: "0 4px 20px -2px rgba(42, 20, 11, 0.06), 0 2px 6px -1px rgba(42, 20, 11, 0.04)",
        gold: "0 8px 24px -4px rgba(212, 155, 42, 0.28)",
      },
    },
  },
  plugins: [],
};
