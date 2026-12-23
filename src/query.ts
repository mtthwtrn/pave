import type { IsAny, PrevDepth, Simplify } from './type-utils.ts';

export type UntypedQuery =
  | { _?: string; $?: any; _type?: { [K in keyof any]: never } }
  | { [K: string]: UntypedQuery };

export type SchemaTypes = { [K: string]: any };

type Deref<Types extends SchemaTypes, Node> = Node extends keyof Types
  ? Types[Node]
  : Node;

type DeepReadonlyInput<T, Depth extends number = 8> = [Depth] extends [never]
  ? T
  : T extends ((...args: any[]) => any) | Date | RegExp
    ? T
    : T extends readonly unknown[]
      ? { readonly [K in keyof T]: DeepReadonlyInput<T[K], PrevDepth[Depth]> }
      : T extends { [K: string]: any }
        ? { readonly [K in keyof T]: DeepReadonlyInput<T[K], PrevDepth[Depth]> }
        : T;

type ExactArrayInput<
  Actual,
  Expected extends readonly unknown[],
  Depth extends number
> = Actual extends readonly unknown[]
  ? number extends Expected['length']
    ? readonly [] extends Expected
      ? number extends Actual['length']
        ? readonly ExactInput<
            Actual[number],
            Expected[number],
            PrevDepth[Depth]
          >[]
        : {
            readonly [K in keyof Actual]: ExactInput<
              Actual[K],
              Expected[number],
              PrevDepth[Depth]
            >;
          }
      : Expected
    : number extends Actual['length']
      ? Expected
      : {
          readonly [K in keyof Expected]: K extends keyof Actual
            ? | ExactInput<
                  Exclude<Actual[K], undefined>,
                  Exclude<Expected[K], undefined>,
                  PrevDepth[Depth]
                >
              | Extract<Expected[K], undefined>
            : Expected[K];
        }
  : Expected;

type ExactInput<Actual, Expected, Depth extends number = 6> = [Depth] extends [
  never
]
  ? Expected
  : IsAny<Actual> extends true
    ? Expected
    : Expected extends ((...args: any[]) => any) | Date | RegExp
      ? Expected
      : Expected extends readonly unknown[]
        ? ExactArrayInput<Actual, Expected, Depth>
        : Expected extends { readonly [K: string]: any }
          ? string extends keyof Expected
            ? Expected
            : Actual extends { readonly [K: string]: any }
              ? Actual extends readonly unknown[]
                ? Expected
                : Expected & {
                    readonly [
                      K in Exclude<keyof Actual, keyof Expected>
                    ]: never;
                  } & {
                    readonly [K in keyof Actual & keyof Expected]?:
                      | ExactInput<
                          Exclude<Actual[K], undefined>,
                          Exclude<Expected[K], undefined>,
                          PrevDepth[Depth]
                        >
                      | Extract<Expected[K], undefined>;
                  }
              : Expected
          : Expected;

type InputClause<
  Types extends SchemaTypes,
  Node,
  IgnoreInput extends boolean = false
> = IgnoreInput extends true
  ? {}
  : Deref<Types, Node> extends { input: infer I; inputRequired: true }
    ? { $: DeepReadonlyInput<I> }
    : Deref<Types, Node> extends { input: infer I }
      ? { $?: DeepReadonlyInput<I> }
      : { $?: never };

type ValidateInputClause<
  Types extends SchemaTypes,
  Node,
  Q,
  IgnoreInput extends boolean = false
> = IgnoreInput extends true
  ? {}
  : Deref<Types, Node> extends { input: infer I; inputRequired: true }
    ? {
        $: '$' extends keyof Q
          ? ExactInput<Q['$'], DeepReadonlyInput<I>>
          : DeepReadonlyInput<I>;
      }
    : Deref<Types, Node> extends { input: infer I }
      ? {
          $?: '$' extends keyof Q
            ? ExactInput<Exclude<Q['$'], undefined>, DeepReadonlyInput<I>>
            : DeepReadonlyInput<I>;
        }
      : { $?: never };

type FieldKeyStrings<Fields> = `${keyof Fields & (string | number)}`;

type HasField<Fields, K> = K extends keyof Fields
  ? true
  : K extends `${infer N extends number}`
    ? N extends keyof Fields
      ? true
      : false
    : K extends number
      ? `${K}` extends keyof Fields
        ? true
        : false
      : false;

type LookupField<Fields, K> = K extends keyof Fields
  ? Fields[K]
  : K extends `${infer N extends number}`
    ? N extends keyof Fields
      ? Fields[N]
      : never
    : K extends number
      ? `${K}` extends keyof Fields
        ? Fields[`${K}`]
        : never
      : never;

export type LooseQuery<
  Types extends SchemaTypes,
  Node,
  Seen extends keyof Types = never,
  IgnoreInput extends boolean = false
> = Node extends keyof Types
  ? Node extends Seen
    ? InputClause<Types, Types[Node], IgnoreInput> & { [K: string]: any }
    : LooseQuery<Types, Types[Node], Seen | Node, IgnoreInput>
  : Node extends { kind: 'wrap'; of: infer Of }
    ? InputClause<Types, Node, IgnoreInput> & LooseQuery<Types, Of, Seen, true>
    : Node extends { kind: 'nullable' | 'optional' | 'array'; of: infer Of }
      ? LooseQuery<Types, Of, Seen, IgnoreInput>
      : Node extends { kind: 'scalar' }
        ? InputClause<Types, Node, IgnoreInput> & {
            _?: string;
            _type?: { [K in keyof any]: never };
          }
        : Node extends {
              kind: 'oneOf';
              variants: infer V extends { [K: string]: any };
            }
          ? InputClause<Types, Node, IgnoreInput> & {
              _?: string;
              _type?: { [K in keyof any]: never };
            } & {
              [K in keyof V & string as `_on_${K}`]?: LooseQuery<
                Types,
                V[K],
                Seen
              >;
            }
          : Node extends {
                kind: 'object';
                fields: infer F extends { [K: string]: any };
              }
            ? InputClause<Types, Node, IgnoreInput> & {
                _?: string;
                _type?: { [K in keyof any]: never };
              } & {
                [K in keyof F]?:
                  | LooseQuery<Types, F[K], Seen>
                  | { _: FieldKeyStrings<F> | '_type'; [alias: string]: any };
              } & { [alias: string]: any }
            : { [K: string]: any };

type AliasedFieldError<Fields extends { [K: string]: any }> = {
  _: FieldKeyStrings<Fields> | '_type';
};

type ValidateAliasEntry<
  Types extends SchemaTypes,
  Fields extends { [K: string]: any },
  DefaultType,
  Entry,
  Depth extends number
> = Entry extends { _: infer Target extends string }
  ? Target extends '_type'
    ? { _: '_type'; $?: never } & ValidateScalarEntries<Omit<Entry, '_'>>
    : HasField<Fields, Target> extends true
      ? { _: Target } & ValidateQuery<
          Types,
          LookupField<Fields, Target>,
          Omit<Entry, '_'>,
          false,
          PrevDepth[Depth]
        >
      : [DefaultType] extends [never]
        ? AliasedFieldError<Fields>
        : { _: Target } & ValidateQuery<
            Types,
            DefaultType,
            Omit<Entry, '_'>,
            false,
            PrevDepth[Depth]
          >
  : [DefaultType] extends [never]
    ? AliasedFieldError<Fields>
    : ValidateQuery<Types, DefaultType, Entry, false, PrevDepth[Depth]>;

type ValidateObjectEntry<
  Types extends SchemaTypes,
  Fields extends { [K: string]: any },
  DefaultType,
  K extends PropertyKey,
  Entry,
  Depth extends number
> = Entry extends any
  ? Entry extends undefined
    ? undefined
    : Entry extends { _: string }
      ? ValidateAliasEntry<Types, Fields, DefaultType, Entry, Depth>
      : HasField<Fields, K> extends true
        ? ValidateQuery<
            Types,
            LookupField<Fields, K>,
            Entry,
            false,
            PrevDepth[Depth]
          >
        : ValidateAliasEntry<Types, Fields, DefaultType, Entry, Depth>
  : never;

type ValidateObjectEntries<
  Types extends SchemaTypes,
  Fields extends { [K: string]: any },
  DefaultType,
  Q,
  Depth extends number
> = {
  [K in keyof Q]: K extends '$' | '_'
    ? Q[K]
    : K extends '_type'
      ? Q[K] extends undefined
        ? undefined
        : { [P in keyof any]: never }
      : ValidateObjectEntry<Types, Fields, DefaultType, K, Q[K], Depth>;
};

type ValidateOneOfEntry<
  Types extends SchemaTypes,
  Variant,
  Entry,
  Depth extends number
> = Entry extends any
  ? Entry extends undefined
    ? undefined
    : ValidateQuery<Types, Variant, Entry, false, PrevDepth[Depth]>
  : never;

type ValidateOneOfEntries<
  Types extends SchemaTypes,
  Variants extends { [K: string]: any },
  Q,
  Depth extends number
> = {
  [K in keyof Q]: K extends '$' | '_'
    ? Q[K]
    : K extends '_type'
      ? Q[K] extends undefined
        ? undefined
        : { [P in keyof any]: never }
      : K extends `_on_${infer V}`
        ? V extends keyof Variants
          ? ValidateOneOfEntry<Types, Variants[V], Q[K], Depth>
          : never
        : Q[K] extends undefined
          ? undefined
          : never;
};

type ValidateScalarEntries<Q> = {
  [K in keyof Q]: K extends '$' | '_'
    ? Q[K]
    : K extends '_type'
      ? Q[K] extends undefined
        ? undefined
        : { [P in keyof any]: never }
      : Q[K] extends undefined
        ? undefined
        : never;
};

export type ValidateQuery<
  Types extends SchemaTypes,
  Node,
  Q,
  IgnoreInput extends boolean = false,
  Depth extends number = 12
> =
  IsAny<Q> extends true
    ? any
    : Q extends any
      ? [Depth] extends [never]
        ? Q
        : string extends keyof Q
          ? Q extends { [K: string]: infer V }
            ? IsAny<V> extends true
              ? Q
              : ValidateQueryCore<Types, Node, Q, IgnoreInput, Depth>
            : ValidateQueryCore<Types, Node, Q, IgnoreInput, Depth>
          : ValidateQueryCore<Types, Node, Q, IgnoreInput, Depth>
      : never;

type ValidateQueryCore<
  Types extends SchemaTypes,
  Node,
  Q,
  IgnoreInput extends boolean,
  Depth extends number
> =
  Deref<Types, Node> extends { kind: 'wrap'; of: infer Of }
    ? ValidateInputClause<Types, Deref<Types, Node>, Q, IgnoreInput> &
        ValidateQuery<Types, Of, Q, true, Depth>
    : Deref<Types, Node> extends {
          kind: 'nullable' | 'optional' | 'array';
          of: infer Of;
        }
      ? ValidateQuery<Types, Of, Q, IgnoreInput, Depth>
      : Deref<Types, Node> extends { kind: 'scalar' }
        ? ValidateInputClause<Types, Deref<Types, Node>, Q, IgnoreInput> &
            ValidateScalarEntries<Q>
        : Deref<Types, Node> extends {
              kind: 'oneOf';
              variants: infer V extends { [K: string]: any };
            }
          ? ValidateInputClause<Types, Deref<Types, Node>, Q, IgnoreInput> &
              ValidateOneOfEntries<Types, V, Q, Depth>
          : Deref<Types, Node> extends {
                kind: 'object';
                fields: infer F extends { [K: string]: any };
              }
            ? ValidateInputClause<Types, Deref<Types, Node>, Q, IgnoreInput> &
                ValidateObjectEntries<
                  Types,
                  F,
                  Deref<Types, Node> extends { defaultType: infer D }
                    ? D
                    : never,
                  Q,
                  Depth
                >
            : { [K in keyof any]: never };

export type ValidateQueryOrFalse<
  Types extends SchemaTypes,
  Node,
  Q
> = Q extends false ? false : ValidateQuery<Types, Node, Q>;

type ResolvedTypeName<Name extends string> = [Name] extends [never]
  ? null
  : Name;

type QueriedKeys<Q> = string extends keyof Q
  ? Exclude<keyof Q, '$' | '_' | '_type' | number>
  : Exclude<keyof Q, '$' | '_' | '_type'>;

type ActiveQueriedKeys<Q> = string extends keyof Q
  ? QueriedKeys<Q>
  : {
      [K in QueriedKeys<Q>]: [Exclude<Q[K], undefined>] extends [never]
        ? never
        : K;
    }[QueriedKeys<Q>];

type RequiredQueriedKeys<Q> = string extends keyof Q
  ? ActiveQueriedKeys<Q>
  : {
      [K in ActiveQueriedKeys<Q>]: {} extends Pick<Q, K> ? never : K;
    }[ActiveQueriedKeys<Q>];

type OptionalQueriedKeys<Q> = string extends keyof Q
  ? never
  : {
      [K in ActiveQueriedKeys<Q>]: {} extends Pick<Q, K> ? K : never;
    }[ActiveQueriedKeys<Q>];

type NonTypeQueriedKeys<Q> = string extends keyof Q
  ? ActiveQueriedKeys<Q>
  : {
      [K in ActiveQueriedKeys<Q>]: Exclude<Q[K], undefined> extends {
        _: '_type';
      }
        ? never
        : K;
    }[ActiveQueriedKeys<Q>];

type HasExplicitTypeKey<Q> = string extends keyof Q
  ? '_type' extends keyof Q
    ? { [K in keyof any]: never } extends Q['_type']
      ? [Q['_type']] extends [Q[string]]
        ? false
        : 'required'
      : false
    : false
  : '_type' extends keyof Q
    ? [Exclude<Q['_type'], undefined>] extends [never]
      ? false
      : {} extends Pick<Q, '_type'>
        ? 'optional'
        : 'required'
    : false;

type TypeFieldResult<Q, Name extends string, InjectType extends boolean> =
  HasExplicitTypeKey<Q> extends 'required'
    ? { _type: ResolvedTypeName<Name> }
    : HasExplicitTypeKey<Q> extends 'optional'
      ? InjectType extends true
        ? [RequiredQueriedKeys<Q>] extends [never]
          ? { _type?: ResolvedTypeName<Name> }
          : { _type: ResolvedTypeName<Name> }
        : { _type?: ResolvedTypeName<Name> }
      : InjectType extends true
        ? [RequiredQueriedKeys<Q>] extends [never]
          ? [OptionalQueriedKeys<Q>] extends [never]
            ? {}
            : { _type?: ResolvedTypeName<Name> }
          : { _type: ResolvedTypeName<Name> }
        : {};

type FieldResult<
  Types extends SchemaTypes,
  Fields extends { [K: string]: any },
  DefaultType,
  Key extends PropertyKey,
  Entry,
  InjectType extends boolean,
  Name extends string,
  Depth extends number
> = Entry extends { _: infer Target extends string }
  ? Target extends '_type'
    ? ResolvedTypeName<Name>
    : HasField<Fields, Target> extends true
      ? InferQueryResult<
          Types,
          LookupField<Fields, Target>,
          Omit<Entry, '_'>,
          InjectType,
          never,
          PrevDepth[Depth]
        >
      : [DefaultType] extends [never]
        ? unknown
        : InferQueryResult<
            Types,
            DefaultType,
            Omit<Entry, '_'>,
            InjectType,
            never,
            PrevDepth[Depth]
          >
  : HasField<Fields, Key> extends true
    ? InferQueryResult<
        Types,
        LookupField<Fields, Key>,
        Entry,
        InjectType,
        never,
        PrevDepth[Depth]
      >
    : [DefaultType] extends [never]
      ? unknown
      : InferQueryResult<
          Types,
          DefaultType,
          Entry,
          InjectType,
          never,
          PrevDepth[Depth]
        >;

type ObjectFieldsResult<
  Types extends SchemaTypes,
  Fields extends { [K: string]: any },
  DefaultType,
  Q,
  InjectType extends boolean,
  Name extends string,
  Depth extends number
> = {
  -readonly [K in RequiredQueriedKeys<Q>]: FieldResult<
    Types,
    Fields,
    DefaultType,
    K,
    Exclude<Q[K], undefined>,
    InjectType,
    Name,
    Depth
  >;
} & {
  -readonly [K in OptionalQueriedKeys<Q>]?: FieldResult<
    Types,
    Fields,
    DefaultType,
    K,
    Exclude<Q[K], undefined>,
    InjectType,
    Name,
    Depth
  >;
};

type DefaultExpandedValue<
  Types extends SchemaTypes,
  Fields extends { [K: string]: any },
  DefaultType,
  Depth extends number
> = InferQueryResult<
  Types,
  DefaultType | Fields[keyof Fields],
  {},
  false,
  never,
  PrevDepth[Depth]
>;

type ObjectResult<
  Types extends SchemaTypes,
  Fields extends { [K: string]: any },
  DefaultType,
  Q,
  InjectType extends boolean,
  Name extends string,
  Depth extends number
> = [NonTypeQueriedKeys<Q>] extends [never]
  ? [DefaultType] extends [never]
    ? Simplify<
        ObjectFieldsResult<
          Types,
          Fields,
          DefaultType,
          Q,
          InjectType,
          Name,
          Depth
        > &
          TypeFieldResult<Q, Name, InjectType>
      >
    : keyof (ObjectFieldsResult<
          Types,
          Fields,
          DefaultType,
          Q,
          InjectType,
          Name,
          Depth
        > &
          TypeFieldResult<Q, Name, InjectType>) extends never
      ? { [K: string]: DefaultExpandedValue<Types, Fields, DefaultType, Depth> }
      : {
          [K: string]:
            | DefaultExpandedValue<Types, Fields, DefaultType, Depth>
            | (ObjectFieldsResult<
                Types,
                Fields,
                DefaultType,
                Q,
                InjectType,
                Name,
                Depth
              > &
                TypeFieldResult<Q, Name, InjectType>)[keyof (ObjectFieldsResult<
                Types,
                Fields,
                DefaultType,
                Q,
                InjectType,
                Name,
                Depth
              > &
                TypeFieldResult<Q, Name, InjectType>)];
        } & ObjectFieldsResult<
          Types,
          Fields,
          DefaultType,
          Q,
          InjectType,
          Name,
          Depth
        > &
          TypeFieldResult<Q, Name, InjectType>
  : Simplify<
      ObjectFieldsResult<
        Types,
        Fields,
        DefaultType,
        Q,
        InjectType,
        Name,
        Depth
      > &
        TypeFieldResult<Q, Name, InjectType>
    >;

type OneOfVariantResult<
  Types extends SchemaTypes,
  Variant,
  Q,
  K extends string,
  InjectType extends boolean,
  Depth extends number
> = `_on_${K}` extends keyof Q
  ? [Exclude<Q[`_on_${K}`], undefined>] extends [never]
    ? InferQueryResult<Types, Variant, {}, false, K, PrevDepth[Depth]>
    : {} extends Pick<Q, `_on_${K}`>
      ? | InferQueryResult<
            Types,
            Variant,
            Exclude<Q[`_on_${K}`], undefined>,
            InjectType,
            K,
            PrevDepth[Depth]
          >
        | InferQueryResult<Types, Variant, {}, false, K, PrevDepth[Depth]>
      : InferQueryResult<
          Types,
          Variant,
          Q[`_on_${K}`],
          InjectType,
          K,
          PrevDepth[Depth]
        >
  : InferQueryResult<Types, Variant, {}, false, K, PrevDepth[Depth]>;

export type InferQueryResult<
  Types extends SchemaTypes,
  Node,
  Q,
  InjectType extends boolean = false,
  Name extends string = never,
  Depth extends number = 12
> =
  IsAny<Q> extends true
    ? any
    : Q extends any
      ? [Depth] extends [never]
        ? unknown
        : string extends keyof Q
          ? Q extends { [K: string]: infer V }
            ? IsAny<V> extends true
              ? any
              : InferQueryResultCore<Types, Node, Q, InjectType, Name, Depth>
            : InferQueryResultCore<Types, Node, Q, InjectType, Name, Depth>
          : InferQueryResultCore<Types, Node, Q, InjectType, Name, Depth>
      : never;

type InferQueryResultCore<
  Types extends SchemaTypes,
  Node,
  Q,
  InjectType extends boolean,
  Name extends string,
  Depth extends number
> = Node extends keyof Types & string
  ? InferQueryResult<Types, Types[Node], Q, InjectType, Node, Depth>
  : Node extends { kind: 'wrap'; of: infer Of }
    ? InferQueryResult<Types, Of, Q, InjectType, Name, Depth>
    : Node extends { kind: 'nullable'; of: infer Of }
      ? InferQueryResult<Types, Of, Q, InjectType, Name, Depth> | null
      : Node extends { kind: 'optional'; of: infer Of }
        ? InferQueryResult<Types, Of, Q, InjectType, Name, Depth> | undefined
        : Node extends { kind: 'array'; of: infer Of }
          ? InferQueryResult<Types, Of, Q, InjectType, never, Depth>[]
          : Node extends { kind: 'scalar'; value: infer V }
            ? V
            : Node extends {
                  kind: 'oneOf';
                  variants: infer V extends { [K: string]: any };
                }
              ? {
                  [K in keyof V & string]: OneOfVariantResult<
                    Types,
                    V[K],
                    Q,
                    K,
                    InjectType,
                    Depth
                  >;
                }[keyof V & string]
              : Node extends {
                    kind: 'object';
                    fields: infer F extends { [K: string]: any };
                  }
                ? ObjectResult<
                    Types,
                    F,
                    Node extends { defaultType: infer D } ? D : never,
                    Q,
                    InjectType,
                    Name,
                    Depth
                  >
                : unknown;

export const createDefineQuery =
  <Types extends SchemaTypes>() =>
  <
    const Node extends keyof Types & string,
    const Q extends LooseQuery<Types, Node>
  >(
    _type: Node,
    query: Q & NoInfer<ValidateQuery<Types, Node, Q>>
  ): Q =>
    query;
