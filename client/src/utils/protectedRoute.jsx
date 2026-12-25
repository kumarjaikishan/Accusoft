import React, { useEffect } from 'react';
import { Outlet, Navigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { toast } from './toast';

const ProtectedRoutes = () => {
    const isLogin = useSelector(state => state.login.islogin);

    useEffect(() => {
        if (!isLogin) {
            toast.warn("You are not logged in", { autoClose: 2300, toastId: "auth-toast" });
        }
    }, [isLogin]);

    if (!isLogin) {
        return <Navigate to="/logout" replace />;
    }

    return <Outlet />;
};

export default ProtectedRoutes;
