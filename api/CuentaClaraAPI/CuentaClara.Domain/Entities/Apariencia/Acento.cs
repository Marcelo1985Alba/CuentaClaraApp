namespace CuentaClara.Domain.Entities.Apariencia
{
    /// <summary>
    /// Color de acento (SPEC 12, A1): el del usuario (Users.AparienciaAcento) o el de un cliente (Clientes.Acento).
    /// Se guarda como texto. Los ids y el orden tienen que ser los mismos que $cc-acentos (_palette.scss) y ACENTOS
    /// (core/apariencia/acentos.ts): npm run temas los compara leyendo este archivo, así que el enum queda simple,
    /// un miembro por línea, sin valores explícitos, atributos ni comentarios entre los miembros.
    /// </summary>
    public enum Acento
    {
        Esmeralda,
        Cian,
        Azul,
        Indigo,
        Violeta,
        Grafito
    }
}
