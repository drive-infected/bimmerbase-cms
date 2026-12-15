import './style.css';
export const metadata = {
  title: 'BimmerBase · E39 530i · DT65',
  robots: 'noindex, nofollow',
};
export default function Layout({ children }) {
  return (
    <html>
      <body>{children}</body>
    </html>
  );
}
