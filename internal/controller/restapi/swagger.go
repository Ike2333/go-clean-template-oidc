package restapi

import (
	"io/fs"
	"net/http"
	"strings"

	"github.com/evrone/go-clean-template/internal/controller/restapi/problem"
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
				problem.Abort(ctx, http.StatusInternalServerError, "API documentation unavailable")

				return
			}

			ctx.Data(http.StatusOK, "text/html; charset=utf-8", data)
		case "/doc.json":
			doc, err := swag.ReadDoc(swag.Name)
			if err != nil {
				problem.Abort(ctx, http.StatusInternalServerError, "API documentation unavailable")

				return
			}

			ctx.Data(http.StatusOK, "application/json; charset=utf-8", []byte(doc))
		case "/swagger-initializer.js":
			ctx.Data(http.StatusOK, "application/javascript; charset=utf-8", []byte(_swaggerInitializerJS))
		default:
			if _, err := fs.Stat(swaggerFiles.FS, strings.TrimPrefix(ctx.Param("any"), "/")); err != nil {
				problem.Abort(ctx, http.StatusNotFound, "documentation asset not found")

				return
			}

			fileServer.ServeHTTP(ctx.Writer, ctx.Request)
		}
	}
}
