import React from 'react';

import type {AxiosError} from 'axios';

import type {ListBranchesRequest, ListBranchesResponse} from '../../../../shared/api/listBranches';
import api from '../../../services/api';
import {toaster} from '../../../services/toaster';
import {getErrorMessageFromAxios} from '../../../utils/common';

export type RefType = NonNullable<ListBranchesRequest['refType']>;

interface UseRefNamesOptions {
    project: string;
    refType: RefType;
    filter: string;
    errorTitle: string;
    selectedName?: string;
    retry?: number;
    enabled?: boolean;
}

export function useRefNames({
    project,
    refType,
    filter,
    errorTitle,
    selectedName,
    retry = 0,
    enabled = true,
}: UseRefNamesOptions) {
    const toasterName = React.useId();
    const latestSelectedName = React.useRef(selectedName);
    latestSelectedName.current = selectedName;
    const scope = JSON.stringify([project, refType, filter, retry]);
    const [result, setResult] = React.useState<{
        scope: string;
        names: string[];
        error: AxiosError<{message?: string}> | null;
    }>();

    React.useEffect(() => {
        setResult(undefined);
        if (!enabled) {
            return;
        }

        let active = true;
        const fetchNames = async (query?: string) => {
            const response = await api.request<ListBranchesRequest, ListBranchesResponse>({
                action: 'listBranches',
                data: {project, refType, query},
            });
            return response.branches;
        };
        const timer = setTimeout(
            async () => {
                try {
                    const names = await fetchNames(filter || undefined);
                    const selected = latestSelectedName.current;
                    if (active && !filter && selected && !names.includes(selected)) {
                        names.push(...(await fetchNames(selected)));
                    }
                    if (active) {
                        setResult({
                            scope,
                            names: Array.from(new Set(names)),
                            error: null,
                        });
                    }
                } catch (error) {
                    if (active) {
                        setResult({
                            scope,
                            names: [],
                            error: error as AxiosError<{message?: string}>,
                        });
                    }
                }
            },
            filter ? 300 : 0,
        );
        return () => {
            active = false;
            clearTimeout(timer);
        };
    }, [enabled, project, refType, filter, scope]);

    const current = enabled && result?.scope === scope ? result : undefined;
    const error = current?.error ?? null;

    React.useEffect(() => {
        if (error) {
            toaster.add({
                name: toasterName,
                title: errorTitle,
                content: getErrorMessageFromAxios(error),
                theme: 'danger',
            });
        }
        return () => toaster.remove(toasterName);
    }, [error, errorTitle, toasterName]);

    return {names: current?.names ?? [], loading: enabled && !current, error};
}
