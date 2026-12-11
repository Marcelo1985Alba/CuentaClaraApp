namespace CuentaClara.Application.Clientes
{
    /// <summary>CUIT argentino: 11 dígitos con dígito verificador (módulo 11). Acepta guiones, espacios y puntos.</summary>
    public static class ValidadorCuit
    {
        private static readonly int[] Pesos = { 5, 4, 3, 2, 7, 6, 5, 4, 3, 2 };

        /// <summary>
        /// Normaliza el CUIT a 11 dígitos. Vacío → (true, null). Valido es false si no tiene 11 dígitos o el
        /// verificador no coincide.
        /// </summary>
        public static (bool Valido, string? Cuit) Normalizar(string? texto)
        {
            if (string.IsNullOrWhiteSpace(texto))
                return (true, null);

            var limpio = new string(texto.Where(c => c is not ('-' or ' ' or '.')).ToArray());
            if (limpio.Length != 11 || !limpio.All(char.IsAsciiDigit))
                return (false, null);

            var suma = 0;
            for (var i = 0; i < 10; i++)
                suma += (limpio[i] - '0') * Pesos[i];
            var verificador = 11 - suma % 11;
            if (verificador == 11)
                verificador = 0;
            if (verificador == 10 || verificador != limpio[10] - '0')
                return (false, null);

            return (true, limpio);
        }

        /// <summary>"20123456786" → "20-12345678-6". Otro largo: el texto tal cual.</summary>
        public static string? Formatear(string? cuit) =>
            cuit is { Length: 11 } ? $"{cuit[..2]}-{cuit[2..10]}-{cuit[10]}" : cuit;
    }
}
