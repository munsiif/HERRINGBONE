import { AlertTriangle, ChevronLeft, ChevronRight, Minus, TrendingDown, TrendingUp } from 'lucide-react';
import { formatCurrency, formatNumber } from '../../../../utils/formatters';

export const CHART_COLORS = {
    navy: '#142B49',
    navyLight: '#2E4C73',
    gold: '#C5A77B',
    goldDark: '#A18B6D',
    sage: '#4F7A5B',
    burgundy: '#9E4738',
    slate: '#6B7280',
    sand: '#D8CCB9',
};

export const PIE_PALETTE = ['#142B49', '#C5A77B', '#4F7A5B', '#2E4C73', '#9E4738', '#8A6518', '#6B7280'];

export function KpiCard({
    label,
    value,
    isMoney = false,
    previousValue,
    pctChange,
    invertTrend = false,
    note,
}) {
    const formattedValue = isMoney ? formatCurrency(value, { decimals: false }) : formatNumber(value);
    const hasPct = pctChange !== null && pctChange !== undefined && !Number.isNaN(Number(pctChange));
    const numPct = hasPct ? Number(pctChange) : 0;

    let trendClass = 'is-neutral';
    let TrendIcon = Minus;
    if (hasPct && numPct > 0) {
        trendClass = invertTrend ? 'is-down' : 'is-up';
        TrendIcon = TrendingUp;
    } else if (hasPct && numPct < 0) {
        trendClass = invertTrend ? 'is-up' : 'is-down';
        TrendIcon = TrendingDown;
    }

    return (
        <div className="reports-kpi-card">
            <span className="reports-kpi-label">{label}</span>
            <span className="reports-kpi-value">{formattedValue}</span>
            {(hasPct || previousValue !== undefined) && (
                <div className="reports-kpi-footer">
                    {hasPct ? (
                        <span className={`reports-trend ${trendClass}`}>
                            <TrendIcon size={12} />
                            {numPct > 0 ? '+' : ''}
                            {numPct.toFixed(1)}%
                        </span>
                    ) : (
                        <span className="reports-trend is-neutral">No prior baseline</span>
                    )}
                    {previousValue !== undefined && (
                        <span className="reports-kpi-prev">
                            Prev: {isMoney ? formatCurrency(previousValue) : formatNumber(previousValue)}
                        </span>
                    )}
                </div>
            )}
            {note && <span className="reports-kpi-note">{note}</span>}
        </div>
    );
}

export function ReportSkeleton() {
    return (
        <div>
            <div className="reports-skeleton-grid">
                {[1, 2, 3, 4].map((i) => (
                    <div key={i} className="reports-skeleton-box" />
                ))}
            </div>
            <div className="reports-skeleton-chart" />
        </div>
    );
}

export function ReportError({ message, onRetry }) {
    return (
        <div className="reports-error" role="alert">
            <AlertTriangle size={20} />
            <span>{message || 'Unable to load report data.'}</span>
            {onRetry && (
                <button type="button" className="reports-btn reports-btn--secondary reports-btn--sm" onClick={onRetry}>
                    Retry
                </button>
            )}
        </div>
    );
}

export function ReportEmpty({ message = 'No data available for the selected reporting period and filters.' }) {
    return <div className="reports-empty">{message}</div>;
}

export function ChartTooltip({ active, payload, label, currencyKeys = [] }) {
    if (!active || !payload || !payload.length) return null;
    return (
        <div className="reports-tooltip">
            {label && <div className="reports-tooltip-label">{label}</div>}
            {payload.map((entry) => {
                const isMoney = currencyKeys.includes(entry.dataKey);
                return (
                    <div key={entry.dataKey} className="reports-tooltip-row">
                        <span>{entry.name}</span>
                        <strong>{isMoney ? formatCurrency(entry.value, { decimals: true }) : formatNumber(entry.value)}</strong>
                    </div>
                );
            })}
        </div>
    );
}

export function PaginationBar({ pagination, onPageChange }) {
    if (!pagination || pagination.total_pages <= 1) return null;
    return (
        <div className="reports-pagination">
            <span>
                Page {pagination.page} of {pagination.total_pages} ({formatNumber(pagination.total_items)} records)
            </span>
            <div className="reports-pagination-btns">
                <button
                    type="button"
                    className="reports-btn reports-btn--secondary reports-btn--sm"
                    disabled={!pagination.has_previous}
                    onClick={() => onPageChange(pagination.page - 1)}
                >
                    <ChevronLeft size={13} /> Prev
                </button>
                <button
                    type="button"
                    className="reports-btn reports-btn--secondary reports-btn--sm"
                    disabled={!pagination.has_next}
                    onClick={() => onPageChange(pagination.page + 1)}
                >
                    Next <ChevronRight size={13} />
                </button>
            </div>
        </div>
    );
}
