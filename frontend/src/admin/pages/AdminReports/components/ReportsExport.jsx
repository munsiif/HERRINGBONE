import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Download, FileSpreadsheet, FileText, Table } from 'lucide-react';
import { exportReport } from '../../../../api/adminReportsService';

const EXPORTABLE_TABS = new Set([
    'sales',
    'products',
    'customers',
    'orders',
    'inventory',
    'financial',
    'coupons',
]);

function ReportsExport({ activeTab, params, notify }) {
    const [open, setOpen] = useState(false);
    const [downloading, setDownloading] = useState(false);
    const wrapRef = useRef(null);

    const exportTarget = EXPORTABLE_TABS.has(activeTab) ? activeTab : 'sales';

    useEffect(() => {
        const onDocClick = (e) => {
            if (wrapRef.current && !wrapRef.current.contains(e.target)) {
                setOpen(false);
            }
        };
        document.addEventListener('mousedown', onDocClick);
        return () => document.removeEventListener('mousedown', onDocClick);
    }, []);

    const handleDownload = async (format) => {
        setOpen(false);
        setDownloading(true);
        try {
            const filename = await exportReport({
                report: exportTarget,
                format,
                params,
            });
            notify?.('success', `Downloaded ${filename}`);
        } catch (err) {
            notify?.(
                'error',
                err?.response?.data?.error || 'Export failed. Please verify your date range and try again.'
            );
        } finally {
            setDownloading(false);
        }
    };

    return (
        <div className="reports-export-wrap" ref={wrapRef}>
            <button
                type="button"
                className="reports-btn reports-btn--primary"
                disabled={downloading}
                onClick={() => setOpen((o) => !o)}
            >
                <Download size={14} />
                {downloading ? 'Generating…' : `Export ${exportTarget}`}
                <ChevronDown size={13} />
            </button>

            {open && (
                <div className="reports-export-menu" role="menu">
                    <button type="button" className="reports-export-option" onClick={() => handleDownload('csv')}>
                        <Table size={15} /> Export as CSV
                    </button>
                    <button type="button" className="reports-export-option" onClick={() => handleDownload('xlsx')}>
                        <FileSpreadsheet size={15} /> Export as Excel (.xlsx)
                    </button>
                    <button type="button" className="reports-export-option" onClick={() => handleDownload('pdf')}>
                        <FileText size={15} /> Export as PDF Report
                    </button>
                </div>
            )}
        </div>
    );
}

export default ReportsExport;
