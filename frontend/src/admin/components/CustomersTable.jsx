
import { useEffect, useState } from 'react';
import { Search, X } from 'lucide-react';
import {
    getCustomers,
    toggleCustomerStatus
} from '../../api/customerService';

import './CustomersTable.css';

function CustomersTable() {
    const [customers, setCustomers] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    const [searchTerm, setSearchTerm] = useState('');
    const [searchQuery, setSearchQuery] = useState('');

    const [page, setPage] = useState(1);
    const [totalCount, setTotalCount] = useState(0);

    const pageSize = 10;
    const totalPages = Math.ceil(totalCount / pageSize);

    const [updatingId, setUpdatingId] = useState(null);

    // Fetch customers
    useEffect(() => {
        const fetchCustomers = async () => {
            try {
                setLoading(true);
                setError('');

                const data = await getCustomers(searchQuery, page);

                setCustomers(data.results);
                setTotalCount(data.count);

            } catch (err) {
                setError('Failed to load customers.');
                console.error(err);

            } finally {
                setLoading(false);
            }
        };

        fetchCustomers();

    }, [searchQuery, page]);

    // Search customers
    const handleSearch = (e) => {
        e.preventDefault();
        setPage(1);
        setSearchQuery(searchTerm.trim());
    };

    // Clear search
    const handleClearSearch = () => {
        setSearchTerm('');
        setSearchQuery('');
        setPage(1);
    };

    // Block and unblock customers
    const handleToggleStatus = async (customer) => {
        const newStatus = !customer.is_active;
        const action = newStatus ? 'unblock' : 'block';

        const confirmed = window.confirm(
            `Are you sure you want to ${action} this customer?`
        );

        if (!confirmed) return;

        try {
            setUpdatingId(customer.id);

            await toggleCustomerStatus(customer.id, newStatus);

            // Update affected customer locally
            setCustomers(prev =>
                prev.map(item =>
                    item.id === customer.id
                        ? { ...item, is_active: newStatus }
                        : item
                )
            );

        } catch (err) {
            console.error(err);
            alert('Failed to update customer status.');

        } finally {
            setUpdatingId(null);
        }
    };

    // Component JSX
    return (
        <div className="customers-section">

            <form
                className="customers-search"
                onSubmit={handleSearch}
            >
                <Search size={18} />

                <input
                    type="text"
                    placeholder="Search by name, email or phone..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                />

                {searchTerm && (
                    <button
                        type="button"
                        onClick={handleClearSearch}
                        aria-label="Clear search"
                    >
                        <X size={17} />
                    </button>
                )}

                <button type="submit">
                    Search
                </button>
            </form>

            <div className="customers-table-wrapper">
                <table className="customers-table">

                    <thead>
                        <tr>
                            <th>CUSTOMER</th>
                            <th>EMAIL</th>
                            <th>PHONE</th>
                            <th>JOINED DATE</th>
                            <th>STATUS</th>
                            <th>ACTION</th>
                        </tr>
                    </thead>

                    <tbody>
                        {loading ? (
                            <tr>
                                <td colSpan="6">
                                    Loading customers...
                                </td>
                            </tr>
                        ) : error ? (
                            <tr>
                                <td colSpan="6">{error}</td>
                            </tr>
                        ) : customers.length === 0 ? (
                            <tr>
                                <td colSpan="6">
                                    No customers found.
                                </td>
                            </tr>
                        ) : (
                            customers.map((customer) => (
                                <tr key={customer.id}>

                                    <td>
                                        {customer.first_name} {customer.last_name}
                                    </td>

                                    <td>{customer.email}</td>

                                    <td>{customer.phone || '—'}</td>

                                    <td>
                                        {new Date(
                                            customer.date_joined
                                        ).toLocaleDateString()}
                                    </td>

                                    <td>
                                        {customer.is_active
                                            ? 'Active'
                                            : 'Blocked'}
                                    </td>

                                    <td>
                                        <button
                                            className={`customer-status-btn ${
                                                customer.is_active
                                                    ? 'block-btn'
                                                    : 'unblock-btn'
                                            }`}
                                            onClick={() =>
                                                handleToggleStatus(customer)
                                            }
                                            disabled={
                                                updatingId === customer.id
                                            }
                                        >
                                            {updatingId === customer.id
                                                ? 'Updating...'
                                                : customer.is_active
                                                    ? 'Block'
                                                    : 'Unblock'}
                                        </button>
                                    </td>

                                </tr>
                            ))
                        )}
                    </tbody>

                </table>
            </div>

            {/* Pagination */}
            <div className="customers-pagination">

                <span>
                    Showing {customers.length > 0
                        ? (page - 1) * pageSize + 1
                        : 0}
                    {' - '}
                    {(page - 1) * pageSize + customers.length}
                    {' of '}
                    {totalCount} customers
                </span>

                <div>
                    <button
                        disabled={page === 1 || loading}
                        onClick={() => setPage(page - 1)}
                    >
                        Previous
                    </button>

                    <span>
                        Page {page} of {totalPages || 1}
                    </span>

                    <button
                        disabled={page >= totalPages || loading}
                        onClick={() => setPage(page + 1)}
                    >
                        Next
                    </button>
                </div>

            </div>

        </div>
    );
}

export default CustomersTable;
