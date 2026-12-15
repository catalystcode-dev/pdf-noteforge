import localFont from "next/font/local";

/** Fraunces, the font of the headings (licence beside the file). */
export const heading = localFont({
  src: "./fonts/fraunces-latin-wght-normal.woff2",
  weight: "100 900",
  variable: "--font-heading",
  display: "swap",
});
