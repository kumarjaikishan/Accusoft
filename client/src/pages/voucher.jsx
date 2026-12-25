import { useEffect, useState, useCallback } from 'react';
import Expprint from './office exp/expprint';
import { useParams } from 'react-router-dom';
import { useDispatch } from 'react-redux';
import { toast } from '../utils/toast';
import { setloader } from '../store/login';
import { useApi } from '../utils/useApi';

const Voucher = () => {
    const [exp, setexp] = useState([]);
    const { expId } = useParams();
    const dispatch = useDispatch();
    const { request } = useApi();

    const expfetchen = useCallback(async () => {
        if (!expId) return;
        dispatch(setloader(true));
        try {
            const data = await request({
                url: 'expdetail',
                method: 'POST',
                body: { expId },
                suppressToast: true,
            });
            setexp(data?.data || []);
        } catch (error) {
            toast.warn(error?.message || "Something went wrong", { autoClose: 1300 });
            console.error(error);
        } finally {
            dispatch(setloader(false));
        }
    }, [expId, dispatch, request]);

    useEffect(() => {
        expfetchen();
    }, [expfetchen]);

    return (
        <div className='w-full h-full flex flex-col items-center print:color-adjust-exact'>
            <Expprint inp={exp} />
        </div>
    );
};

export default Voucher;
