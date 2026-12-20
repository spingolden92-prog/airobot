// Dissolvenza morbida a ogni cambio pagina
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="page-in">{children}</div>
}
