const inrFormatter = new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
});

const inrPreciseFormatter = new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
});

const numberFormatter = new Intl.NumberFormat('en-IN');

export function formatCurrency(value, { decimals = false } = {}) {
    const num = Number(value ?? 0);
    if (Number.isNaN(num)) return '₹0';
    return decimals ? inrPreciseFormatter.format(num) : inrFormatter.format(num);
}

export function formatNumber(value) {
    const num = Number(value ?? 0);
    if (Number.isNaN(num)) return '0';
    return numberFormatter.format(num);
}

export function formatDate(isoString) {
    if (!isoString) return '—';
    const d = new Date(isoString);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
    });
}

export function formatRelativeTime(isoString) {
    if (!isoString) return '';
    const d = new Date(isoString);
    if (Number.isNaN(d.getTime())) return '';

    const diffSec = Math.floor((Date.now() - d.getTime()) / 1000);
    if (diffSec < 60) return 'Just now';
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `${diffMin}m ago`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return `${diffHr}h ago`;
    const diffDay = Math.floor(diffHr / 24);
    if (diffDay < 30) return `${diffDay}d ago`;
    return formatDate(isoString);
}

export function formatPctChange(pct) {
    if (pct === null || pct === undefined) {
        return { text: 'No prior period data', direction: 'neutral' };
    }
    const num = Number(pct);
    if (Number.isNaN(num)) {
        return { text: '—', direction: 'neutral' };
    }
    if (num > 0) {
        return { text: `+${num.toFixed(1)}% vs prior period`, direction: 'up' };
    }
    if (num < 0) {
        return { text: `${num.toFixed(1)}% vs prior period`, direction: 'down' };
    }
    return { text: '0.0% vs prior period', direction: 'neutral' };
}

export function formatStatusLabel(status) {
    if (!status) return '—';
    const map = {
        pending_payment: 'Pending Payment',
        placed: 'Pending',
        confirmed: 'Processing',
        shipped: 'Shipped',
        out_for_delivery: 'Out for Delivery',
        delivered: 'Delivered',
        cancelled: 'Cancelled',
        paid: 'Paid',
        pending: 'Pending',
        failed: 'Failed',
        refund_pending: 'Refund Pending',
        refunded: 'Refunded',
    };
    return map[status] || status.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}
