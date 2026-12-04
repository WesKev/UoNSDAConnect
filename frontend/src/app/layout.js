
import "bootstrap/dist/css/bootstrap.min.css";
import "./globals.css";

export const metadata = {
  title: "UoNSDA Connect | Nine campuses. One church family.",
  description:
    "Your Home far away from home. Connect with the University of Nairobi Seventh-day Adventist Church across nine campuses. Anchored in Christ. Active in missions.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
