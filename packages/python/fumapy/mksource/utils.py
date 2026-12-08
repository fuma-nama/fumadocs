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

    s = "("
    positional_only = True
    keyword_only = False
    for i, p in enumerate(parameters):
        if i != 0:
            s += ", "
        if p.kind != griffe.ParameterKind.positional_only:
            if positional_only and i != 0:
                s += "/, "
            positional_only = False

            if p.kind == griffe.ParameterKind.keyword_only:
                if not keyword_only:
                    s += "*, "
                keyword_only = True

        if p.kind == griffe.ParameterKind.var_keyword:
            s += f"**{p.name}"
        elif p.kind == griffe.ParameterKind.var_positional:
            s += f"*{p.name}"
            keyword_only = True
        else:
            s += p.name
            if p.default is not None:
                s += f"={p.default}"

    if positional_only and parameters:
        s += ", /"
    s += ")"
    if func.returns:
        s += f" -> {func.returns}"

    return s


def filter_non_imported(d: dict[str, griffe.Object]) -> dict:
    return {k: v for k, v in d.items() if not v.is_imported}


def stringify_expr(expr: griffe.Expr | str | None) -> str | None:
    if isinstance(expr, griffe.Expr):
        return "".join(
            elem if isinstance(elem, str) else elem.canonical_path
            for elem in expr.iterate(flat=True)
        )
    return expr
