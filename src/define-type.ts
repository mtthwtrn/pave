import type {
  Get,
  Query,
  Schema,
  SubType,
  Type,
  TypeOptions
} from './index.ts';
import type { IsAny, PrevDepth, Simplify } from './type-utils.ts';

type SchemaStructuralKey =
  | 'arrayOf'
  | 'input'
  | 'nullable'
  | 'object'
  | 'oneOf'
  | 'optional'
  | 'resolve'
  | 'type'
  | 'validate';

type IsEmptyResolveNode<T> = T extends readonly unknown[]
  ? false
  : T extends { readonly [K: string]: unknown }
    ? [Extract<keyof T, SchemaStructuralKey>] extends [never]
      ? true
      : false
    : false;

type IsEnumOneOf<U extends { readonly [K: string]: unknown }> =
  keyof U extends never
    ? false
    : {
          [K in keyof U]: IsEmptyResolveNode<U[K]> extends true ? never : K;
        }[keyof U] extends never
      ? true
      : false;

type InferMode = 'input' | 'resolved';

type MutableLiteral<T, Depth extends number = 6> = [Depth] extends [never]
  ? T
  : T extends readonly unknown[]
    ? { -readonly [K in keyof T]: MutableLiteral<T[K], PrevDepth[Depth]> }
    : T extends { readonly [K: string]: unknown }
      ? { -readonly [K in keyof T]: MutableLiteral<T[K], PrevDepth[Depth]> }
      : T;

type ResolveScalarType<Scalars, K extends PropertyKey> = K extends keyof Scalars
  ? Scalars[K] extends { kind: 'scalar'; value: infer V }
    ? V
    : Scalars[K] extends { kind: string }
      ? unknown
      : Scalars[K]
  : unknown;

type HasDefaultValue<T> = T extends { readonly defaultValue: infer D }
  ? [Exclude<D, undefined>] extends [never]
    ? false
    : true
  : false;

type IsOptionalInputField<T> = T extends
  | { readonly optional: unknown }
  | { readonly nullable: unknown }
  | { readonly defaultValue: unknown }
  ? true
  : false;

type IsOptionalResolvedField<T> =
  HasDefaultValue<T> extends true
    ? false
    : T extends { readonly optional: unknown }
      ? true
      : T extends { readonly nullable: infer U }
        ? IsOptionalResolvedField<U>
        : false;

type IsOptionalField<T, Mode extends InferMode> = Mode extends 'input'
  ? IsOptionalInputField<T>
  : IsOptionalResolvedField<T>;

type InferForMode<
  T,
  Mode extends InferMode,
  Scalars,
  ConstantTypes extends string,
  Depth extends number
> = Mode extends 'input'
  ? InferInput<T, Scalars, ConstantTypes, Depth>
  : InferResolvedInput<T, Scalars, ConstantTypes, Depth>;

type InferObjectFields<
  U extends { readonly [K: string]: unknown },
  Mode extends InferMode,
  Scalars,
  ConstantTypes extends string,
  Depth extends number
> = Simplify<
  {
    -readonly [
      K in keyof U as IsOptionalField<U[K], Mode> extends false ? K : never
    ]: InferForMode<U[K], Mode, Scalars, ConstantTypes, PrevDepth[Depth]>;
  } & {
    -readonly [
      K in keyof U as IsOptionalField<U[K], Mode> extends true ? K : never
    ]?: Mode extends 'input'
      ? Exclude<
          InferForMode<U[K], Mode, Scalars, ConstantTypes, PrevDepth[Depth]>,
          undefined
        >
      : InferForMode<U[K], Mode, Scalars, ConstantTypes, PrevDepth[Depth]>;
  }
>;

type InferRequiredTuple<
  T extends readonly unknown[],
  Mode extends InferMode,
  Scalars,
  ConstantTypes extends string,
  Depth extends number
> = {
  -readonly [K in keyof T]: InferForMode<
    T[K],
    Mode,
    Scalars,
    ConstantTypes,
    PrevDepth[Depth]
  >;
};

type InferTupleInput<
  T extends readonly unknown[],
  Scalars,
  ConstantTypes extends string,
  Depth extends number
> = T extends readonly [...infer Init, infer Last]
  ? IsOptionalInputField<Last> extends true
    ? [
        ...InferTupleInput<Init, Scalars, ConstantTypes, Depth>,
        Exclude<
          InferInput<Last, Scalars, ConstantTypes, PrevDepth[Depth]>,
          undefined
        >?
      ]
    : InferRequiredTuple<T, 'input', Scalars, ConstantTypes, Depth>
  : [];

type InferTuple<
  T extends readonly unknown[],
  Mode extends InferMode,
  Scalars,
  ConstantTypes extends string,
  Depth extends number
> = Mode extends 'input'
  ? InferTupleInput<T, Scalars, ConstantTypes, Depth>
  : InferRequiredTuple<T, 'resolved', Scalars, ConstantTypes, Depth>;

type InferStructural<
  T,
  Mode extends InferMode,
  Scalars,
  ConstantTypes extends string,
  Depth extends number
> = T extends undefined
  ? undefined
  : T extends string
    ? ResolveScalarType<Scalars, T>
    : T extends readonly unknown[]
      ? InferTuple<T, Mode, Scalars, ConstantTypes, Depth>
      : T extends { readonly optional: infer U }
        ? Mode extends 'resolved'
          ? HasDefaultValue<T> extends true
            ? InferForMode<U, Mode, Scalars, ConstantTypes, PrevDepth[Depth]>
            : | InferForMode<U, Mode, Scalars, ConstantTypes, PrevDepth[Depth]>
              | undefined
          : | InferForMode<U, Mode, Scalars, ConstantTypes, PrevDepth[Depth]>
            | undefined
        : T extends { readonly nullable: infer U }
          ? Mode extends 'input'
            ? | InferForMode<U, Mode, Scalars, ConstantTypes, PrevDepth[Depth]>
              | null
              | undefined
            : InferForMode<
                U,
                Mode,
                Scalars,
                ConstantTypes,
                PrevDepth[Depth]
              > | null
          : T extends { readonly arrayOf: infer U }
            ? InferForMode<U, Mode, Scalars, ConstantTypes, PrevDepth[Depth]>[]
            : T extends {
                  readonly oneOf: infer U extends {
                    readonly [K: string]: unknown;
                  };
                }
              ? IsEnumOneOf<U> extends true
                ? keyof U & string
                : {
                    [K in keyof U]: InferForMode<
                      U[K],
                      Mode,
                      Scalars,
                      ConstantTypes,
                      PrevDepth[Depth]
                    >;
                  }[keyof U]
              : T extends {
                    readonly object: infer U extends readonly unknown[];
                    readonly defaultType: infer D;
                  }
                ? [
                    ...InferRequiredTuple<
                      U,
                      Mode,
                      Scalars,
                      ConstantTypes,
                      Depth
                    >,
                    ...InferForMode<
                      D,
                      Mode,
                      Scalars,
                      ConstantTypes,
                      PrevDepth[Depth]
                    >[]
                  ]
                : T extends {
                      readonly object: infer U extends readonly unknown[];
                    }
                  ? InferTuple<U, Mode, Scalars, ConstantTypes, Depth>
                  : T extends {
                        readonly object: infer U extends {
                          readonly [K: string]: unknown;
                        };
                        readonly defaultType: infer D;
                      }
                    ? keyof U extends never
                      ? {
                          [K: string]: InferForMode<
                            D,
                            Mode,
                            Scalars,
                            ConstantTypes,
                            PrevDepth[Depth]
                          >;
                        }
                      : InferObjectFields<
                          U,
                          Mode,
                          Scalars,
                          ConstantTypes,
                          Depth
                        > & {
                          [K: string]: InferForMode<
                            D | U[keyof U],
                            Mode,
                            Scalars,
                            ConstantTypes,
                            PrevDepth[Depth]
                          >;
                        }
                    : T extends {
                          readonly object: infer U extends {
                            readonly [K: string]: unknown;
                          };
                        }
                      ? InferObjectFields<
                          U,
                          Mode,
                          Scalars,
                          ConstantTypes,
                          Depth
                        >
                      : T extends {
                            readonly type: ConstantTypes;
                            readonly typeInput: infer V;
                          }
                        ? MutableLiteral<V>
                        : T extends { readonly type: infer U }
                          ? InferForMode<
                              U,
                              Mode,
                              Scalars,
                              ConstantTypes,
                              PrevDepth[Depth]
                            >
                          : unknown;

export type InferInput<
  T,
  Scalars = {},
  ConstantTypes extends string = 'constant',
  Depth extends number = 8
> = [Depth] extends [never]
  ? unknown
  : T extends { readonly defaultValue: unknown }
    ? InferStructural<T, 'input', Scalars, ConstantTypes, Depth> | undefined
    : InferStructural<T, 'input', Scalars, ConstantTypes, Depth>;

type ApplyValidateTransform<T, Structural> = T extends {
  readonly validate: (...args: any[]) => infer R;
}
  ? IsAny<R> extends true
    ? Structural
    : IsOptionalResolvedField<T> extends true
      ? T extends { readonly nullable: unknown }
        ? R | null | undefined
        : R | undefined
      : T extends { readonly nullable: unknown }
        ? R | null
        : R
  : Structural;

export type InferResolvedInput<
  T,
  Scalars = {},
  ConstantTypes extends string = 'constant',
  Depth extends number = 8
> = [Depth] extends [never]
  ? unknown
  : ApplyValidateTransform<
      T,
      InferStructural<T, 'resolved', Scalars, ConstantTypes, Depth>
    >;

type ReadonlyRecursive<T> = T | readonly ReadonlyRecursive<T>[];

export type ReadonlyType<O extends TypeOptions = {}> = ReadonlyRecursive<
  | (O['typeName'] extends string ? O['typeName'] : string)
  | ((
      | { readonly optional: ReadonlyType<O> }
      | { readonly nullable: ReadonlyType<O> }
      | {
          readonly arrayOf: ReadonlyType<O>;
          readonly minLength?: number;
          readonly maxLength?: number;
        }
      | {
          readonly oneOf: { readonly [K: string]: ReadonlyType<O> };
          readonly resolveType: (value: any) => string;
        }
      | {
          readonly object:
            | { readonly [K: string]: ReadonlyType<O> }
            | readonly ReadonlyType<O>[];
          readonly defaultType?: ReadonlyType<O>;
        }
      | {
          readonly input?: ReadonlyType<O>;
          readonly type?: ReadonlyType<O>;
          readonly typeInput?: any;
          readonly resolve?: ((options: any) => any) | {} | null;
        }
    ) & {
      readonly cost?: number | ((options: any) => number);
      readonly defaultValue?: any;
      readonly validate?: (options: any) => any;
    } & Get<O['extensions'], {}>)
>;

export type ResolveTypeDefinition<
  Scalars = {},
  O extends TypeOptions = {},
  I extends ReadonlyType<O> | undefined = undefined,
  InputExtensions = {},
  ConstantTypes extends string = 'constant'
> = {
  cost?:
    | number
    | ((options: {
        context: Get<O['context'], any>;
        cost: number;
        input: NoInfer<InferResolvedInput<I, Scalars, ConstantTypes>>;
        object: Get<O['object'], any>;
        path: string[];
        query: Query;
        schema: Schema<O>;
        type: SubType<O>;
        value: Get<O['value'], any>;
      }) => number);
  defaultValue?: any;
  input?: I;
  resolve?:
    | ((options: {
        context: Get<O['context'], any>;
        input: NoInfer<InferResolvedInput<I, Scalars, ConstantTypes>>;
        object: Get<O['object'], any>;
        path: string[];
        query: Query;
        schema: Schema<O>;
        type: SubType<O>;
        value: Get<O['value'], any>;
      }) => any)
    | {}
    | null;
  type?: SubType<O>;
  typeInput?: any;
  validate?: (options: {
    context: Get<O['context'], any>;
    input: NoInfer<InferResolvedInput<I, Scalars, ConstantTypes>>;
    object: Get<O['object'], any>;
    path: string[];
    query: Query;
    schema: Schema<O>;
    type: SubType<O>;
    value: Get<O['resolvedValue'], any>;
  }) => any;
} & Omit<Get<O['extensions'], {}>, keyof InputExtensions> &
  InputExtensions;

export const defineType = <
  const I extends ReadonlyType | undefined = undefined
>(
  definition: ResolveTypeDefinition<{}, {}, I>
): Type => definition as unknown as Type;

export const createDefineType =
  <
    Scalars = {},
    O extends TypeOptions = {},
    ConstantTypes extends string = 'constant'
  >() =>
  <const I extends ReadonlyType<O> | undefined = undefined>(
    definition: ResolveTypeDefinition<Scalars, O, I, {}, ConstantTypes>
  ): Type<O> =>
    definition as unknown as Type<O>;
