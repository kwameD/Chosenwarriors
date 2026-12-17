/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        purplePrimary: "#664553",
        purpleHover: "#402c36",
        deepPurple: "#241B3A",
        goldAccent: "#E8C28C",
        warmGold: "#F8F0DB",
        softBg: "#F7F5F1",
        darkText: "#191718",
        coralPop: "#C67A69",
        skyPop: "#8EB6C9",
        mintPop: "#8FB8A4"
      },
      fontFamily: {
        sans: ["DM Sans", "system-ui", "sans-serif"]
      },
      boxShadow: {
        soft: "0 16px 40px rgba(26, 26, 26, 0.08)"
      }
    },
  },
  plugins: [],
}
