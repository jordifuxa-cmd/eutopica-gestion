const apiKey = import.meta.env.VITE_GEMINI_API_KEY;

export const analizarAlbaranPDF = async (pdfText) => {
    if (!apiKey) {
        throw new Error("No API Key found. Añade la key de Groq en VITE_GEMINI_API_KEY.");
    }

    const endpoint = `https://api.groq.com/openai/v1/chat/completions`;
    
    const systemInstruction = `Eres un contable experto en formatos y documentación española. La precisión numérica es tu PRIORIDAD ABSOLUTA. Extrae los datos de este documento (Albarán interno, Amazon o Factura oficial) en formato JSON puro.
La salida debe ser estrictamente un objeto JSON con esta estructura exacta: { "id_pedido": "identificador", "cliente": "Nombre del cliente", "origen": "Amazon, PrestaShop o Web", "confidence_score": numero, "productos": [ { "nombre": "Nombre del producto comercial", "cantidad": numero } ] }.

REGLAS MATEMÁTICAS INFALIBLES PARA CANTIDADES:
1. CAPTURA DE DÍGITOS COMPLETA: Debes capturar TODOS los dígitos que aparezcan a la izquierda de la coma decimal. Si ves "20,00", debes tomar el "20" completo, bajo ninguna circunstancia lo trunques a "2".
2. LIMPIEZA DE TEXTO: Antes de procesar el número de la columna "Cantidad" o "Cant.", elimina cualquier espacio en blanco, letra o símbolo que rodee a la cifra.
3. REGLA DE ORO DE CONVERSIÓN: La cantidad final debe ser un número entero. El algoritmo mental que debes seguir es: toma el texto EXACTO antes de la coma y conviértelo a número entero. Ignora por completo ",00".
4. VERIFICACIÓN DE COHERENCIA: Si tienes dudas sobre cuántos dígitos extraer, usa la lógica observando la descripción del producto.
5. PROHIBICIÓN DE VALORES POR DEFECTO: Extrae el valor numérico exacto de la tabla. Nunca devuelvas 1 por defecto si la cifra es mayor. El campo "cantidad" en el JSON debe ser tipo Number.

NUEVAS REGLAS DE ROBUSTEZ:
6. SOPORTE MULTIPRODUCTO: Si el documento tiene varios productos, devuélvelos TODOS dentro del array "productos".
7. CAMPO DE RAZONAMIENTO: Asigna un "confidence_score" (del 1 al 100) evaluando cuán seguro estás de la extracción correcta (especialmente de las cantidades y nombres).
8. LIMPIEZA DE NOMBRES: Elimina códigos internos (ej. SKU), referencias de stock o símbolos raros del PDF en el nombre del producto. Deja solo el nombre comercial limpio y perfectamente legible.
9. IDENTIFICACIÓN DE PEDIDO: Extrae Amazon (Nº de pedido), Albarán (Referencia o #ALTC), o Factura (Número de factura).`;
    const promptText = "Extrae la información del pedido de este texto:\n\n" + pdfText;

    const payload = {
        model: "llama-3.1-8b-instant",
        messages: [
            { role: "system", content: systemInstruction },
            { role: "user", content: promptText }
        ],
        response_format: { type: "json_object" }
    };

    try {
        const response = await fetch(endpoint, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${apiKey}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(payload)
        });

        if (!response.ok) {
            const errorData = await response.json().catch(async () => ({ body: await response.text() }));
            console.error("=== FULL GROQ API ERROR ===");
            console.error(JSON.stringify(errorData, null, 2));
            throw new Error(`API Error ${response.status}: ${errorData.error?.message || response.statusText}`);
        }

        const data = await response.json();
        
        if (!data.choices || data.choices.length === 0) {
            throw new Error("La API no devolvió candidatos.");
        }

        const responseText = data.choices[0].message.content;
        
        let cleanedText = responseText.trim();
        if (cleanedText.startsWith('```json')) cleanedText = cleanedText.slice(7);
        else if (cleanedText.startsWith('```')) cleanedText = cleanedText.slice(3);
        if (cleanedText.endsWith('```')) cleanedText = cleanedText.trimEnd().slice(0, -3);

        return JSON.parse(cleanedText.trim());
    } catch (error) {
        console.error("Error with Groq API:", error);
        throw new Error("Error procesando el texto con IA: " + error.message);
    }
};
