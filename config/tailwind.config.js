/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: ["class"],
  content: [
    "../src/renderer/**/*.{js,ts,jsx,tsx}",
    "../src/renderer/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    container: {
      center: true,
      padding: "2rem",
      screens: {
        "2xl": "1400px",
      },
    },
    extend: {
      colors: {
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
      },
      fontFamily: {
        sans: ["Geist", "system-ui", "sans-serif"],
        mono: ["Geist Mono", "Monaco", "monospace"],
      },
      boxShadow: {
        // Frosted-glass depth + a 1px top highlight that reads like light hitting
        // the top edge of the panel (the core of the Apple-glass look).
        glass:
          "0 1px 0 0 rgba(255,255,255,0.06) inset, 0 8px 24px -8px rgba(0,0,0,0.55)",
        "glass-lg":
          "0 1px 0 0 rgba(255,255,255,0.08) inset, 0 24px 64px -16px rgba(0,0,0,0.7)",
        // Electric-blue accent glow for the primary action.
        glow: "0 0 0 1px rgba(59,130,246,0.35), 0 8px 28px -6px rgba(37,99,235,0.55)",
        "glow-lg": "0 0 0 1px rgba(59,130,246,0.4), 0 14px 48px -8px rgba(37,99,235,0.65)",
      },
      keyframes: {
        "accordion-down": {
          from: { height: 0 },
          to: { height: "var(--radix-accordion-content-height)" },
        },
        "accordion-up": {
          from: { height: "var(--radix-accordion-content-height)" },
          to: { height: 0 },
        },
        "fade-in-up": {
          from: { opacity: 0, transform: "translateY(12px)" },
          to: { opacity: 1, transform: "translateY(0)" },
        },
        "fade-in-up-fast": {
          from: { opacity: 0, transform: "translateY(8px)" },
          to: { opacity: 1, transform: "translateY(0)" },
        },
        "fade-in": {
          from: { opacity: 0 },
          to: { opacity: 1 },
        },
        shimmer: {
          "100%": { transform: "translateX(100%)" },
        },
        "processing-pulse": {
          "0%, 100%": { opacity: 0.25, transform: "scale(0.8)" },
          "50%": { opacity: 1, transform: "scale(1)" },
        },
        "toast-slide-up": {
          from: { opacity: 0, transform: "translate(-50%, 16px)" },
          to: { opacity: 1, transform: "translate(-50%, 0)" },
        },
        "toast-slide-down": {
          from: { opacity: 1, transform: "translate(-50%, 0)" },
          to: { opacity: 0, transform: "translate(-50%, 16px)" },
        },
        // Slow drift of the ambient background glow blobs — the "vibrancy".
        "aurora-1": {
          "0%, 100%": { transform: "translate(0, 0) scale(1)" },
          "50%": { transform: "translate(6%, 8%) scale(1.15)" },
        },
        "aurora-2": {
          "0%, 100%": { transform: "translate(0, 0) scale(1.1)" },
          "50%": { transform: "translate(-8%, -6%) scale(1)" },
        },
        "glow-pulse": {
          "0%, 100%": { opacity: 0.5 },
          "50%": { opacity: 1 },
        },
      },
      animation: {
        "accordion-down": "accordion-down 0.2s ease-out",
        "accordion-up": "accordion-up 0.2s ease-out",
        "fade-in-up": "fade-in-up 0.5s cubic-bezier(0.23,1,0.32,1) forwards",
        "fade-in-up-fast": "fade-in-up-fast 0.35s cubic-bezier(0.23,1,0.32,1) forwards",
        "fade-in": "fade-in 0.4s ease-out forwards",
        shimmer: "shimmer 1.8s infinite",
        "processing-pulse": "processing-pulse 1.2s ease-in-out infinite",
        "toast-slide-up": "toast-slide-up 0.32s cubic-bezier(0.23,1,0.32,1)",
        "toast-slide-down": "toast-slide-down 0.22s ease-in forwards",
        "aurora-1": "aurora-1 18s ease-in-out infinite",
        "aurora-2": "aurora-2 22s ease-in-out infinite",
        "glow-pulse": "glow-pulse 3s ease-in-out infinite",
      },
    },
  },
  plugins: [require("tailwindcss-animate")],
};
