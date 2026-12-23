import { AlertCircle, RefreshCw, Inbox } from 'lucide-react';
import './DashboardWidgetState.css';

export function DashboardSkeleton({ rows = 4, variant = 'list' }) {
    if (variant === 'chart') {
        return (
            <div className="hb-skeleton-chart" aria-busy="true" aria-label="Loading chart">
                <div className="hb-skeleton-bar" style={{ height: '42%' }} />
                <div className="hb-skeleton-bar" style={{ height: '68%' }} />
                <div className="hb-skeleton-bar" style={{ height: '55%' }} />
                <div className="hb-skeleton-bar" style={{ height: '84%' }} />
                <div className="hb-skeleton-bar" style={{ height: '60%' }} />
                <div className="hb-skeleton-bar" style={{ height: '75%' }} />
            </div>
        );
    }

    return (
        <div className="hb-skeleton-list" aria-busy="true" aria-label="Loading data">
            {Array.from({ length: rows }).map((_, i) => (
                <div className="hb-skeleton-row" key={i}>
                    <div className="hb-skeleton-line hb-skeleton-line--title" />
                    <div className="hb-skeleton-line hb-skeleton-line--sub" />
                </div>
            ))}
        </div>
    );
}

export function DashboardErrorState({ message = 'Unable to load this section.', onRetry }) {
    return (
        <div className="hb-widget-state hb-widget-state--error" role="alert">
            <AlertCircle size={20} />
            <p>{message}</p>
            {onRetry && (
                <button type="button" className="hb-retry-btn" onClick={onRetry}>
                    <RefreshCw size={12} />
                    <span>RETRY</span>
                </button>
            )}
        </div>
    );
}

export function DashboardEmptyState({ message = 'No records found for this period.' }) {
    return (
        <div className="hb-widget-state hb-widget-state--empty">
            <Inbox size={20} />
            <p>{message}</p>
        </div>
    );
}
