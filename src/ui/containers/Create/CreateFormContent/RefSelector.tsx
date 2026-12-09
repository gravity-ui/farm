import React from 'react';

import {useQueryData} from '@gravity-ui/data-source';
import {BranchesRight, Tag} from '@gravity-ui/icons';
import {Button, Icon, Loader, Select, TextInput, sp} from '@gravity-ui/uikit';
import type {AxiosError} from 'axios';
import {useField} from 'react-final-form';

import type {ListBranchesRequest, ListBranchesResponse} from '../../../../shared/api/listBranches';
import type {ProjectFarmConfig} from '../../../../shared/common';
import {SelectField} from '../../../components/Fields/SelectField/SelectField';
import {TextField} from '../../../components/Fields/TextField/TextField';
import {listBranchesSource} from '../../../data-sources';
import {ci18n} from '../../../i18n-common/ci18n';
import api from '../../../services/api';
import {toaster} from '../../../services/toaster';
import {getErrorMessageFromAxios, getProjectFarmConfig} from '../../../utils/common';

import {i18n} from './i18n';

type RefType = 'branch' | 'tag';

export const supportsGitHubRefs = (config: ProjectFarmConfig) =>
    config.vcs === 'git' &&
    (config.vcsCredentials?.git?.hostname || 'github.com').includes('github');

export const supportsRefSelector = (config: ProjectFarmConfig) =>
    supportsGitHubRefs(config) || config.branchSuggestions === true;

export const LegacyBranchSelector = ({project}: {project: string}) => {
    const query = useQueryData(listBranchesSource, {project});
    React.useEffect(() => {
        if (query.error) {
            toaster.add({
                name: 'branches-error',
                title: ci18n('error-title'),
                content: getErrorMessageFromAxios(query.error as AxiosError<{message?: string}>),
                theme: 'danger',
            });
        } else {
            toaster.remove('branches-error');
        }
        return () => {
            toaster.remove('branches-error');
        };
    }, [query.error]);
    const options = query.data?.map((name) => ({value: name, content: name})) || [];
    return options.length ? (
        <SelectField name="branch" options={options} loading={query.isLoading} />
    ) : (
        <TextField name="branch" />
    );
};

export const encodeBranchRef = (name: string) =>
    /^refs\/(tags|heads)\//.test(name) ? `refs/heads/${name}` : name;

const decodeRef = (value: string) => value.replace(/^refs\/(tags|heads)\//, '');

interface RefSelectorProps {
    project: string;
    onReadyChange(ready: boolean): void;
}

export const RefSelector = ({project, onReadyChange}: RefSelectorProps) => {
    const {input} = useField<string>('branch');
    const gitHubRefs = supportsGitHubRefs(getProjectFarmConfig(project));
    const [refType, setRefType] = React.useState<RefType>(() =>
        gitHubRefs && input.value.startsWith('refs/tags/') ? 'tag' : 'branch',
    );
    const [filter, setFilter] = React.useState('');
    const [branchPopupOpen, setBranchPopupOpen] = React.useState(false);
    const [retry, setRetry] = React.useState(0);
    const [manual, setManual] = React.useState(false);
    const toasterName = React.useId();
    const [state, setState] = React.useState({
        scope: '',
        query: '',
        names: [] as string[],
        loading: true,
        error: null as AxiosError<{message?: string}> | null,
    });
    const scope = `${project}:${refType}:${retry}`;
    const latestValue = React.useRef(input.value);
    latestValue.current = input.value;
    const previousProject = React.useRef(project);
    const sequence = React.useRef(0);
    const current = state.scope === scope && state.query === filter;
    const value = gitHubRefs ? decodeRef(input.value) : input.value;
    const validType =
        refType === 'tag'
            ? input.value.startsWith('refs/tags/')
            : !input.value.startsWith('refs/tags/');
    const loading = !current || state.loading;
    const showControlLoader = gitHubRefs && loading;
    const ready =
        Boolean(value.trim()) &&
        (gitHubRefs
            ? !loading && validType && (state.error ? manual : state.names.includes(value))
            : !filter);
    const errorTitle = i18n(gitHubRefs ? 'ref-error' : 'branch-suggestions-error');

    const encodeRef = (name: string) => {
        if (!gitHubRefs || !name) {
            return name;
        }

        return refType === 'tag' ? `refs/tags/${name}` : encodeBranchRef(name);
    };
    const options = (current ? state.names : []).map((name) => ({
        value: encodeRef(name),
        content: name,
    }));

    React.useEffect(() => {
        if (current && state.error) {
            toaster.add({
                name: toasterName,
                title: errorTitle,
                content: getErrorMessageFromAxios(state.error),
                theme: 'danger',
            });
        }
        return () => toaster.remove(toasterName);
    }, [current, errorTitle, state.error, toasterName]);

    React.useEffect(() => {
        onReadyChange(ready);
    }, [ready, onReadyChange]);

    React.useEffect(() => {
        if (previousProject.current !== project) {
            previousProject.current = project;
            setRefType('branch');
            setFilter('');
        }
    }, [project]);

    React.useEffect(() => {
        const request = ++sequence.current;
        let active = true;
        setState((previous) => ({
            scope,
            query: filter,
            names: previous.scope === scope && previous.query === filter ? previous.names : [],
            loading: true,
            error: null,
        }));
        const timer = setTimeout(
            async () => {
                try {
                    const fetchNames = async (query?: string) => {
                        const response = await api.request<
                            ListBranchesRequest,
                            ListBranchesResponse
                        >({
                            action: 'listBranches',
                            data: {project, refType, query},
                        });
                        return response.branches;
                    };
                    const names = await fetchNames(filter || undefined);
                    const selectedName =
                        gitHubRefs && !filter ? decodeRef(latestValue.current) : '';
                    if (selectedName && !names.includes(selectedName)) {
                        names.push(...(await fetchNames(selectedName)));
                    }
                    if (active && sequence.current === request) {
                        setState({
                            scope,
                            query: filter,
                            names: Array.from(new Set(names)),
                            loading: false,
                            error: null,
                        });
                    }
                } catch (error) {
                    if (active && sequence.current === request) {
                        setState({
                            scope,
                            query: filter,
                            names: [],
                            loading: false,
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
    }, [project, refType, filter, scope, gitHubRefs]);

    const switchType = (nextType: RefType) => {
        if (nextType === refType) {
            return;
        }
        setManual(false);
        setRefType(nextType);
        setFilter('');
        input.onChange(
            nextType === 'branch'
                ? encodeBranchRef(getProjectFarmConfig(project).defaultBranch || '')
                : '',
        );
        onReadyChange(false);
    };

    const selectRef = (ref: string) => {
        input.onChange(ref);
        if (!gitHubRefs) {
            setFilter('');
            setBranchPopupOpen(false);
        }
    };

    return (
        <div style={{display: 'flex', gap: 'var(--g-spacing-2)', minWidth: 0}}>
            <div style={{flex: 1, minWidth: 0}} aria-busy={loading}>
                {gitHubRefs && current && state.error ? (
                    <div
                        style={{
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 'var(--g-spacing-2)',
                        }}
                    >
                        {manual ? (
                            <TextInput
                                aria-label={i18n(
                                    refType === 'branch' ? 'manual-branch' : 'manual-tag',
                                )}
                                placeholder={i18n(
                                    refType === 'branch' ? 'manual-branch' : 'manual-tag',
                                )}
                                value={validType ? value : ''}
                                onUpdate={(name) => input.onChange(encodeRef(name))}
                                onFocus={() => input.onFocus()}
                                onBlur={() => input.onBlur()}
                            />
                        ) : (
                            <Button type="button" onClick={() => setManual(true)}>
                                {i18n('ref-manual')}
                            </Button>
                        )}
                        <Button
                            type="button"
                            onClick={() => {
                                setManual(false);
                                setRetry((previous) => previous + 1);
                                onReadyChange(false);
                            }}
                        >
                            {i18n('ref-retry')}
                        </Button>
                    </div>
                ) : (
                    <Select
                        width="max"
                        aria-label={i18n(refType === 'branch' ? 'branches' : 'tags')}
                        value={input.value ? [input.value] : []}
                        open={gitHubRefs ? undefined : branchPopupOpen}
                        onOpenChange={gitHubRefs ? undefined : setBranchPopupOpen}
                        options={options}
                        placeholder={showControlLoader ? <Loader size="s" /> : undefined}
                        renderSelectedOption={(option) => (
                            <span
                                style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: 'var(--g-spacing-2)',
                                }}
                            >
                                {showControlLoader && <Loader size="s" />}
                                <span>
                                    {option.content ??
                                        (gitHubRefs ? decodeRef(option.value) : option.value)}
                                </span>
                            </span>
                        )}
                        filterable
                        filter={filter}
                        onFilterChange={(nextFilter) => {
                            if (nextFilter !== filter) {
                                setFilter(nextFilter);
                                onReadyChange(false);
                            }
                        }}
                        filterOption={(option, query) =>
                            !gitHubRefs || !query || option.content === query
                        }
                        filterPlaceholder={i18n(gitHubRefs ? 'ref-search' : 'search-branches')}
                        loading={loading}
                        errorMessage={state.error && current ? errorTitle : undefined}
                        validationState={state.error && current ? 'invalid' : undefined}
                        renderEmptyOptions={() => (
                            <div className={sp({p: 3})}>{i18n('ref-empty')}</div>
                        )}
                        renderPopup={
                            gitHubRefs
                                ? undefined
                                : ({renderFilter, renderList}) => (
                                      <React.Fragment>
                                          {renderFilter()}
                                          {renderList()}
                                          {filter.trim() && (
                                              <div className={sp({p: 2})}>
                                                  <Button
                                                      type="button"
                                                      width="max"
                                                      onClick={() => selectRef(filter)}
                                                  >
                                                      {i18n('use-branch-name', {name: filter})}
                                                  </Button>
                                              </div>
                                          )}
                                      </React.Fragment>
                                  )
                        }
                        onUpdate={(values) => selectRef(values[0] || '')}
                        onFocus={() => input.onFocus()}
                        onBlur={() => input.onBlur()}
                    />
                )}
            </div>
            {gitHubRefs &&
                (['branch', 'tag'] as const).map((type) => (
                    <Button
                        key={type}
                        type="button"
                        view="outlined"
                        selected={refType === type}
                        aria-pressed={refType === type}
                        aria-label={i18n(type === 'branch' ? 'branches' : 'tags')}
                        title={i18n(type === 'branch' ? 'branches' : 'tags')}
                        onClick={() => switchType(type)}
                    >
                        <Icon data={type === 'branch' ? BranchesRight : Tag} />
                    </Button>
                ))}
        </div>
    );
};
