
import CustomersTable from '../components/CustomersTable';
import './Customers.css';

function Customers() {
    return (
        <div className="customers-page">

            {/* PAGE HEADER */}
            <div className="customers-header">
                <div>
                    <h1>Customers</h1>
                    <p>
                        Manage your registered customers and account status.
                    </p>
                </div>
            </div>

            {/* CUSTOMER CONTENT */}
            <div className="customers-content">

                {/* CUSTOMER STATISTICS */}
                <div className="customers-stats">

                    <div className="customer-stat-card">
                        <span>TOTAL CUSTOMERS</span>
                        <h2>--</h2>
                    </div>

                    <div className="customer-stat-card">
                        <span>ACTIVE CUSTOMERS</span>
                        <h2>--</h2>
                    </div>

                    <div className="customer-stat-card">
                        <span>BLOCKED CUSTOMERS</span>
                        <h2>--</h2>
                    </div>

                </div>

                {/* CUSTOMER TABLE */}
                <div className="customers-table-section">
                    <CustomersTable />
                </div>

            </div>

        </div>
    );
}

export default Customers;
