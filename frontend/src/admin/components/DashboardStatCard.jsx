import './DashboardStatCard.css';

function DashboardStatCard({
    title,
    value,
    change,
    direction = 'neutral',
    icon: Icon,
    loading = false,
    error = false,
    onClick,
}) {
    const CardTag = onClick ? 'button' : 'div';

    return (
        <CardTag
            type={onClick ? 'button' : undefined}
            className={`dashboard-stat-card ${onClick ? 'is-clickable' : ''}`}
            onClick={onClick}
        >
            <div className="stat-card-header">
                <span>{title}</span>
                {Icon && <Icon size={17} />}
            </div>

            {loading ? (
                <div className="stat-card-skeleton" aria-busy="true">
                    <div className="stat-skel-value" />
                    <div className="stat-skel-change" />
                </div>
            ) : error ? (
                <>
                    <h2 className="stat-value-error">—</h2>
                    <p className="stat-change stat-change--error">Failed to load</p>
                </>
            ) : (
                <>
                    <h2>{value}</h2>
                    <p className={`stat-change stat-change--${direction}`}>{change}</p>
                </>
            )}
        </CardTag>
    );
}

export default DashboardStatCard;
