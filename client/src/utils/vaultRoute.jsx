import React from 'react';
import { Outlet, Navigate } from 'react-router-dom';
import { useSelector } from 'react-redux';

// Feature-flag route guard for Zero-Knowledge Vault:
// - Admins always have access by default (existing admin vault data stays accessible)
// - Non-admin users only have access when vaultEnabled === true
const VaultRoute = () => {
    const user = useSelector((state) => state.userexplist?.user);
    const hasAccess = Boolean(user?.isadmin || user?.vaultEnabled === true);

    if (!hasAccess) {
        return <Navigate to="/404" replace />;
    }

    return <Outlet />;
};

export default VaultRoute;
