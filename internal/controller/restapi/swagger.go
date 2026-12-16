package restapi

import (
	"io/fs"
	"net/http"

	"github.com/gin-gonic/gin"
	swaggerFiles "github.com/swaggo/files/v2"
	"github.com/swaggo/swag"
)

const (
	_swaggerPrefix        = "/swagger/"
	_swaggerInitializerJS = `window.onload = function() {
  window.ui = SwaggerUIBundle({
    url: "./doc.json",
    dom_id: "#swagger-ui",
    deepLinking: true,
    validatorUrl: null,
    presets: [
      SwaggerUIBundle.presets.apis,
      SwaggerUIStandalonePreset
    ],
    plugins: [
      SwaggerUIBundle.plugins.DownloadUrl
    ],
    layout: "StandaloneLayout"
  });
};
`
)

func newSwaggerHandler() gin.HandlerFunc {
	fileServer := http.StripPrefix(_swaggerPrefix, http.FileServerFS(swaggerFiles.FS))

	return func(ctx *gin.Context) {
		switch ctx.Param("any") {
		case "", "/":
			ctx.Redirect(http.StatusMovedPermanently, _swaggerPrefix+"index.html")
		case "/index.html":
			data, err := fs.ReadFile(swaggerFiles.FS, "index.html")
			if err != nil {
				ctx.AbortWithStatus(http.StatusInternalServerError)

				return
			}

			ctx.Data(http.StatusOK, "text/html; charset=utf-8", data)
		case "/doc.json":
			doc, err := swag.ReadDoc(swag.Name)
			if err != nil {
				ctx.AbortWithStatus(http.StatusInternalServerError)

				return
			}

			ctx.Data(http.StatusOK, "application/json; charset=utf-8", []byte(doc))
		case "/swagger-initializer.js":
			ctx.Data(http.StatusOK, "application/javascript; charset=utf-8", []byte(_swaggerInitializerJS))
		default:
			fileServer.ServeHTTP(ctx.Writer, ctx.Request)
		}
	}
}
