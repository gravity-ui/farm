import React from 'react';

import {Button, Select, sp} from '@gravity-ui/uikit';
import {useField} from 'react-final-form';

import type {RefSelectorProps} from './RefSelector';
import {i18n} from './i18n';
import {useRefNames} from './useRefNames';

export const BranchSuggestionsSelector = ({project, onReadyChange}: RefSelectorProps) => {
    const {input} = useField<string>('branch');
    const [filter, setFilter] = React.useState('');
    const [open, setOpen] = React.useState(false);
    const errorTitle = i18n('branch-suggestions-error');
    const {names, loading, error} = useRefNames({
        project,
        refType: 'branch',
        filter,
        errorTitle,
        enabled: open,
    });
    const manualBranch = filter.trim();
    const ready = Boolean(input.value.trim()) && !filter;

    React.useEffect(() => {
        onReadyChange(ready);
    }, [ready, onReadyChange]);

    const selectBranch = (name: string) => {
        input.onChange(name);
        setFilter('');
        setOpen(false);
    };

    return (
        <div style={{minWidth: 0}} aria-busy={loading}>
            <Select
                width="max"
                aria-label={i18n('branches')}
                value={input.value ? [input.value] : []}
                open={open}
                onOpenChange={setOpen}
                options={names.map((name) => ({value: name, content: name}))}
                filterable
                filter={filter}
                onFilterChange={(nextFilter) => {
                    if (nextFilter !== filter) {
                        setFilter(nextFilter);
                        onReadyChange(false);
                    }
                }}
                filterOption={() => true}
                filterPlaceholder={i18n('search-branches')}
                loading={loading}
                errorMessage={error ? errorTitle : undefined}
                validationState={error ? 'invalid' : undefined}
                renderEmptyOptions={() => <div className={sp({p: 3})}>{i18n('ref-empty')}</div>}
                renderPopup={({renderFilter, renderList}) => (
                    <React.Fragment>
                        {renderFilter()}
                        {renderList()}
                        {manualBranch && (
                            <div className={sp({p: 2})}>
                                <Button
                                    type="button"
                                    width="max"
                                    onClick={() => selectBranch(manualBranch)}
                                >
                                    {i18n('use-branch-name', {name: manualBranch})}
                                </Button>
                            </div>
                        )}
                    </React.Fragment>
                )}
                onUpdate={(values) => selectBranch(values[0] || '')}
                onFocus={() => input.onFocus()}
                onBlur={() => input.onBlur()}
            />
        </div>
    );
};
