import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import ReportBugDialog from '../components/ReportBugDialog';

interface ReportBugContextProps {
  /** Opens the app's one report dialog, pointed at the current page. */
  openReport: () => void;
}

const ReportBugContext = createContext<ReportBugContextProps>({ openReport: () => undefined });

/**
 * Owns the app's single report dialog (F48). The header button and the Bugs page's Report button both open this one,
 * so the attached files, the saved report and "Retry files" follow the user (A2).
 */
export function ReportBugProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState('');
  const openReport = useCallback(() => {
    setUrl(typeof window !== 'undefined' ? window.location.href : '');
    setOpen(true);
  }, []);
  const value = useMemo(() => ({ openReport }), [openReport]);
  return (
    <ReportBugContext.Provider value={value}>
      {children}
      <ReportBugDialog open={open} onClose={() => setOpen(false)} initialUrl={url} />
    </ReportBugContext.Provider>
  );
}

export const useReportBug = (): ReportBugContextProps => useContext(ReportBugContext);
