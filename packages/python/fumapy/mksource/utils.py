import griffe


def signature_parameters(obj: griffe.Class | griffe.Function) -> list[griffe.Parameter]:
    """Parameters of the signature, without the implicit `self`/`cls` of methods."""
    parameters = list(obj.parameters)
    if isinstance(obj, griffe.Class) or (
        isinstance(obj.parent, griffe.Class) and "staticmethod" not in obj.labels
    ):
        return parameters[1:]
    return parameters


def build_signature(func: griffe.Function) -> str:
    parameters = signature_parameters(func)

    parts: list[str] = []
    after_var_positional = False
    for i, p in enumerate(parameters):
        if p.kind == griffe.ParameterKind.keyword_only and not after_var_positional:
            parts.append("*")
            after_var_positional = True

        if p.kind == griffe.ParameterKind.var_keyword:
            parts.append(f"**{p.name}")
        elif p.kind == griffe.ParameterKind.var_positional:
            parts.append(f"*{p.name}")
            after_var_positional = True
        elif p.default is not None:
            parts.append(f"{p.name}={p.default}")
        else:
            parts.append(p.name)

        if p.kind == griffe.ParameterKind.positional_only and (
            i == len(parameters) - 1
            or parameters[i + 1].kind != griffe.ParameterKind.positional_only
        ):
            parts.append("/")

    s = f"({', '.join(parts)})"
    if func.returns:
        s += f" -> {func.returns}"

    return s


def filter_non_imported(d: dict[str, griffe.Object]) -> dict:
    return {k: v for k, v in d.items() if not v.is_imported}


def stringify_expr(expr: griffe.Expr | str) -> str:
    if isinstance(expr, griffe.Expr):
        return expr.path
    return expr
