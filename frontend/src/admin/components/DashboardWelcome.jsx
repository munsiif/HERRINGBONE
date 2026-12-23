import { Download, CalendarDays, RefreshCw } from 'lucide-react';
import './DashboardWelcome.css';

const RANGE_OPTIONS = [
    { value: 'today', label: 'Today' },
    { value: '7d', label: 'Last 7 Days' },
    { value: '30d', label: 'Last 30 Days' },
    { value: '90d', label: 'Last 90 Days' },
    { value: 'this_month', label: 'This Month' },
    { value: 'last_month', label: 'Last Month' },
    { value: 'this_year', label: 'This Year' },
    { value: 'custom', label: 'Custom Range' },
];

function getGreeting() {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good morning, Administrator.';
    if (hour < 17) return 'Good afternoon, Administrator.';
    return 'Good evening, Administrator.';
}

function DashboardWelcome({
    dateRange,
    onDateRangeChange,
    customStart,
    customEnd,
    onCustomStartChange,
    onCustomEndChange,
    onApplyCustom,
    onRefresh,
    isRefreshing,
    onExport,
    canExport,
    periodLabel,
}) {
    return (
        <section className="dashboard-welcome">
            <div className="welcome-heading">
                <span className="welcome-eyebrow">
                    HERRINGBONE / ATELIER CONTROL CENTER
                </span>

                <h1>{getGreeting()}</h1>

                <p>
                    {periodLabel
                        ? `Live store performance for ${periodLabel}.`
                        : 'Real-time store performance, orders, and inventory.'}
                </p>
            </div>

            <div className="welcome-actions">
                <div className="welcome-range-group">
                    <div className="date-filter-select-wrap">
                        <CalendarDays size={14} />
                        <select
                            className="date-filter-select"
                            value={dateRange}
                            onChange={(e) => onDateRangeChange(e.target.value)}
                            aria-label="Select dashboard date range"
                        >
                            {RANGE_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                    {opt.label}
                                </option>
                            ))}
                        </select>
                    </div>

                    {dateRange === 'custom' && (
                        <div className="custom-date-inputs">
                            <input
                                type="date"
                                value={customStart}
                                onChange={(e) => onCustomStartChange(e.target.value)}
                                aria-label="Start date"
                            />
                            <span className="custom-date-sep">to</span>
                            <input
                                type="date"
                                value={customEnd}
                                onChange={(e) => onCustomEndChange(e.target.value)}
                                aria-label="End date"
                            />
                            <button
                                type="button"
                                className="custom-date-apply"
                                onClick={onApplyCustom}
                                disabled={!customStart || !customEnd}
                            >
                                Apply
                            </button>
                        </div>
                    )}
                </div>

                <button
                    type="button"
                    className="refresh-button"
                    onClick={onRefresh}
                    disabled={isRefreshing}
                    aria-label="Refresh dashboard"
                >
                    <RefreshCw size={14} className={isRefreshing ? 'spin' : ''} />
                    <span>{isRefreshing ? 'REFRESHING' : 'REFRESH'}</span>
                </button>

                <button
                    type="button"
                    className="export-button"
                    onClick={onExport}
                    disabled={!canExport}
                >
                    <Download size={14} />
                    <span>EXPORT REPORT</span>
                </button>
            </div>
        </section>
    );
}

export default DashboardWelcome;
