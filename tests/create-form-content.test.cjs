const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {test} = require('node:test');
const vm = require('node:vm');
const ts = require('typescript');

function createForm() {
    const values = {
        project: 'example',
        vcs: 'custom',
        branch: 'main',
        instanceConfigName: 'main-only',
    };
    const readValues = () => ({...values});
    const change = (name, value) => {
        values[name] = value;
    };
    const formApi = {change, getState: () => ({values}), batch: (callback) => callback()};
    const submitted = [];
    const effects = [];
    const slots = [];
    let cursor = 0;
    let debounced = readValues();
    const success = (data) => ({data, isFetching: false, isSuccess: true, isError: false});
    const pending = {isFetching: true, isSuccess: false, isError: false};
    const idle = Symbol('idle');
    const responses = new Map([['main', success(['main-only'])]]);
    const useRef = (initial) => (slots[cursor++] ||= {current: initial});
    const react = {
        createElement: (type, props, ...children) => ({type, props, children}),
        useCallback: (callback) => callback,
        useMemo: (callback) => callback(),
        useRef,
        useState(initial) {
            const slot = useRef(initial);
            return [slot.current, (next) => (slot.current = next)];
        },
        useEffect(effect, dependencies) {
            const slot = useRef();
            if (!slot.current || dependencies.some((value, i) => value !== slot.current[i])) {
                slot.current = dependencies;
                effects.push(effect);
            }
        },
    };
    const dependencies = {
        react,
        '@gravity-ui/components': {FormRow: 'FormRow'},
        '@gravity-ui/data-source': {
            idle,
            useQueryData: (_source, params) => {
                if (params === idle) {
                    return {...pending, isFetching: false};
                }
                return responses.get(params.branch) ?? pending;
            },
        },
        '@gravity-ui/uikit': {
            Button: 'Button',
            TextInput: 'TextInput',
            sp: () => '',
            spacing: () => '',
        },
        'react-final-form': {useForm: () => formApi, useFormState: () => ({values})},
        '../../../components/Fields/SelectField/SelectField': {SelectField: 'SelectField'},
        '../../../components/Fields/TextField/TextField': {TextField: 'TextField'},
        '../../../hooks/useDebouncedValue': {useDebouncedValue: () => debounced},
        '../../../i18n-common/ci18n': {ci18n: (key) => key},
        '../../../services/toaster': {toaster: {add() {}, remove() {}}},
        '../../../utils/common': {
            getErrorMessageFromAxios: (error) => error.message,
            getGlobalFarmConfig: () => ({projects: {example: {}}}),
            getProjectFarmConfig: () => ({vcs: 'custom', branchSuggestions: true}),
        },
        './BranchSuggestionsSelector': {BranchSuggestionsSelector: 'BranchSelector'},
        './RefSelector': {
            RefSelector: 'BranchSelector',
            supportsGitHubRefs: () => false,
            supportsRefSelector: () => true,
        },
        './i18n': {i18n: (key) => key},
    };
    const file = path.join(
        __dirname,
        '../src/ui/containers/Create/CreateFormContent/CreateFormContent.tsx',
    );
    const module = {exports: {}};
    vm.runInNewContext(
        ts.transpileModule(fs.readFileSync(file, 'utf8'), {
            fileName: file,
            compilerOptions: {
                module: ts.ModuleKind.CommonJS,
                jsx: ts.JsxEmit.React,
                esModuleInterop: true,
            },
        }).outputText,
        {module, exports: module.exports, require: (name) => dependencies[name] ?? {}},
    );
    return {
        change,
        submitted,
        values,
        settleDebounce: () => (debounced = readValues()),
        refetch(branch, {isFetchedAfterMount}) {
            const previous = responses.get(branch);
            responses.set(branch, {
                ...(previous?.data === undefined ? pending : previous),
                isFetching: true,
                isFetchedAfterMount,
            });
        },
        failFetch(branch) {
            responses.set(branch, {
                ...responses.get(branch),
                error: new Error('Could not refresh configs'),
                isSuccess: false,
                isError: true,
                isFetching: false,
                isFetchedAfterMount: true,
            });
        },
        resolve: (branch, names) => responses.set(branch, success(names)),
        render() {
            cursor = 0;
            const form = module.exports.CreateFormContent({
                handleSubmit: () => submitted.push(readValues()),
                submitting: false,
                hasSubmitErrors: false,
                hasValidationErrors: false,
            });
            effects.splice(0).forEach((effect) => effect());
            return form;
        },
    };
}

function find(node, type, name) {
    if (!node) {
        return undefined;
    }
    if (node.type === type && (!name || node.props?.name === name)) {
        return node;
    }
    return node.children
        ?.flat(Infinity)
        .map((child) => find(child, type, name))
        .find(Boolean);
}

test('changing branches waits for the current configs before allowing manual submission', () => {
    const ui = createForm();
    const initial = ui.render();
    find(initial, 'BranchSelector').props.onReadyChange(true);
    ui.render();
    assert.equal(find(ui.render(), 'Button').props.disabled, false);
    assert.equal(ui.values.instanceConfigName, 'main-only');

    const branch = 'feature/next';
    ui.change('branch', branch);
    const debounce = ui.render();
    assert.equal(find(debounce, 'Button').props.disabled, true);
    debounce.props.onSubmit({preventDefault() {}});
    assert.deepEqual(ui.submitted, []);

    ui.settleDebounce();
    const loading = ui.render();
    assert.equal(find(loading, 'Button').props.disabled, true);
    assert.equal(find(loading, 'TextInput').props.disabled, true);
    loading.props.onSubmit({preventDefault() {}});
    assert.deepEqual(ui.submitted, []);

    ui.resolve(branch, []);
    ui.render();
    const empty = ui.render();
    assert.equal(ui.values.instanceConfigName, '');
    const manualConfig = find(empty, 'TextField', 'instanceConfigName');
    assert.ok(manualConfig);
    assert.ok(!manualConfig.props.disabled);
    assert.equal(find(empty, 'Button').props.disabled, false);

    ui.change('instanceConfigName', 'manual-config');
    ui.render().props.onSubmit({preventDefault() {}});
    assert.deepEqual(
        ui.submitted.map(({branch, instanceConfigName}) => ({branch, instanceConfigName})),
        [{branch, instanceConfigName: 'manual-config'}],
    );
});

test('a cached list cannot enable submission before the refreshed configs arrive', () => {
    const ui = createForm();
    const initial = ui.render();
    const onReadyChange = find(initial, 'BranchSelector').props.onReadyChange;
    onReadyChange(true);
    ui.render();
    ui.render();

    onReadyChange(false);
    ui.render();
    ui.refetch('main', {isFetchedAfterMount: false});
    onReadyChange(true);

    const refreshing = ui.render();
    refreshing.props.onSubmit({preventDefault() {}});
    assert.deepEqual(ui.submitted, []);
    assert.equal(find(refreshing, 'Button').props.disabled, true);

    ui.resolve('main', []);
    ui.render();
    ui.render().props.onSubmit({preventDefault() {}});
    assert.equal(ui.submitted[0].instanceConfigName, '');
});

test('a background refresh keeps the form usable and preserves the selection on failure', () => {
    const ui = createForm();
    ui.resolve('main', ['main-only', 'smoke']);
    find(ui.render(), 'BranchSelector').props.onReadyChange(true);
    ui.render();
    ui.change('instanceConfigName', 'smoke');

    ui.refetch('main', {isFetchedAfterMount: true});
    const refreshing = ui.render();
    assert.equal(find(refreshing, 'Button').props.disabled, false);
    assert.ok(find(refreshing, 'SelectField', 'instanceConfigName'));

    ui.failFetch('main');
    ui.render();
    const failed = ui.render();
    assert.equal(find(failed, 'Button').props.disabled, false);
    assert.ok(find(failed, 'SelectField', 'instanceConfigName'));
    failed.props.onSubmit({preventDefault() {}});
    assert.equal(ui.submitted[0].instanceConfigName, 'smoke');
});

test('manual config stays editable while retrying a failed initial request', () => {
    const ui = createForm();
    const branch = 'feature/manual';
    find(ui.render(), 'BranchSelector').props.onReadyChange(true);
    ui.change('branch', branch);
    ui.settleDebounce();
    assert.equal(find(ui.render(), 'Button').props.disabled, true);

    ui.failFetch(branch);
    ui.render();
    assert.ok(find(ui.render(), 'TextField', 'instanceConfigName'));
    ui.change('instanceConfigName', 'manual-config');

    ui.refetch(branch, {isFetchedAfterMount: true});
    const retrying = ui.render();
    const field = find(retrying, 'TextField', 'instanceConfigName');
    assert.ok(field && !field.props.disabled);
    assert.equal(find(retrying, 'Button').props.disabled, false);

    ui.failFetch(branch);
    ui.render().props.onSubmit({preventDefault() {}});
    assert.equal(ui.submitted[0].instanceConfigName, 'manual-config');
});
