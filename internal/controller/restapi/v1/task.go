package v1

import (
	"errors"
	"net/http"

	"github.com/evrone/go-clean-template/internal/controller/restapi/problem"
	"github.com/evrone/go-clean-template/internal/controller/restapi/v1/request"
	"github.com/evrone/go-clean-template/internal/controller/restapi/v1/response"
	"github.com/evrone/go-clean-template/internal/entity"
	"github.com/gin-gonic/gin"
)

// @Summary     Create task
// @Description Create a new task for the current user
// @ID          create-task
// @Tags        tasks
// @Accept      json
// @Produce     json,application/problem+json
// @Param       request body     request.CreateTask true "Task data"
// @Success     201     {object} entity.Task
// @Failure     400     {object} problem.Detail
// @Failure     401     {object} problem.Detail
// @Failure     403     {object} problem.Detail
// @Failure     500     {object} problem.Detail
// @Security    BearerAuth
// @Router      /tasks/ [post]
func (r *V1) createTask(ctx *gin.Context, m *managementRequest) {
	var body request.CreateTask

	if !r.bind(ctx, &body) {
		return
	}

	task, err := r.tk.Create(ctx.Request.Context(), m.Actor.ID, body.Title, body.Description)
	if err != nil {
		r.l.Error(err, "restapi - v1 - createTask")
		problem.Abort(ctx, http.StatusInternalServerError, "internal server error")

		return
	}

	ctx.JSON(http.StatusCreated, task)
}

// @Summary     List tasks
// @Description List tasks by creation time descending, then ID descending. Total includes all tasks matching the user and status filter.
// @ID          list-tasks
// @Tags        tasks
// @Produce     json,application/problem+json
// @Param       status query    string false "Filter by status" Enums(todo, in_progress, done)
// @Param       limit  query    int    false "Limit"  default(10)
// @Param       offset query    int    false "Offset" default(0)
// @Success     200    {object} response.TaskList
// @Failure     400    {object} problem.Detail
// @Failure     401    {object} problem.Detail
// @Failure     403    {object} problem.Detail
// @Failure     500    {object} problem.Detail
// @Security    BearerAuth
// @Router      /tasks/ [get]
func (r *V1) listTasks(ctx *gin.Context, m *managementRequest) {
	var status *entity.TaskStatus

	if s := ctx.Query("status"); s != "" {
		ts := entity.TaskStatus(s)
		if !ts.Valid() {
			problem.Abort(ctx, http.StatusBadRequest, "invalid task status")

			return
		}

		status = &ts
	}

	req := request.NewPagination(ctx.Request.URL.Query())

	tasks, total, err := r.tk.List(ctx.Request.Context(), m.Actor.ID, status, req.Limit, req.Offset)
	if err != nil {
		r.l.Error(err, "restapi - v1 - listTasks")
		problem.Abort(ctx, http.StatusInternalServerError, "internal server error")

		return
	}

	ctx.JSON(http.StatusOK, response.TaskList{
		Tasks: tasks,
		Total: total,
	})
}

// @Summary     Get task
// @Description Get a task by ID
// @ID          get-task
// @Tags        tasks
// @Produce     json,application/problem+json
// @Param       id  path     string true "Task ID"
// @Success     200 {object} entity.Task
// @Failure     401 {object} problem.Detail
// @Failure     403 {object} problem.Detail
// @Failure     404 {object} problem.Detail
// @Failure     500 {object} problem.Detail
// @Security    BearerAuth
// @Router      /tasks/{id} [get]
func (r *V1) getTask(ctx *gin.Context, m *managementRequest) {
	taskID := ctx.Param("taskId")

	task, err := r.tk.Get(ctx.Request.Context(), m.Actor.ID, taskID)
	if err != nil {
		r.l.Error(err, "restapi - v1 - getTask")

		switch {
		case errors.Is(err, entity.ErrTaskNotFound):
			problem.Abort(ctx, http.StatusNotFound, "task not found")
		case errors.Is(err, entity.ErrTaskForbidden):
			problem.Abort(ctx, http.StatusForbidden, "forbidden")
		default:
			problem.Abort(ctx, http.StatusInternalServerError, "internal server error")
		}

		return
	}

	ctx.JSON(http.StatusOK, task)
}

// @Summary     Update task
// @Description Update task title and description
// @ID          update-task
// @Tags        tasks
// @Accept      json
// @Produce     json,application/problem+json
// @Param       id      path     string            true "Task ID"
// @Param       request body     request.UpdateTask  true "Updated task data"
// @Success     200     {object} entity.Task
// @Failure     400     {object} problem.Detail
// @Failure     401     {object} problem.Detail
// @Failure     403     {object} problem.Detail
// @Failure     404     {object} problem.Detail
// @Failure     500     {object} problem.Detail
// @Security    BearerAuth
// @Router      /tasks/{id} [put]
func (r *V1) updateTask(ctx *gin.Context, m *managementRequest) {
	taskID := ctx.Param("taskId")

	var body request.UpdateTask

	if !r.bind(ctx, &body) {
		return
	}

	task, err := r.tk.Update(ctx.Request.Context(), m.Actor.ID, taskID, body.Title, body.Description)
	if err != nil {
		r.l.Error(err, "restapi - v1 - updateTask")

		switch {
		case errors.Is(err, entity.ErrTaskNotFound):
			problem.Abort(ctx, http.StatusNotFound, "task not found")
		case errors.Is(err, entity.ErrTaskForbidden):
			problem.Abort(ctx, http.StatusForbidden, "forbidden")
		default:
			problem.Abort(ctx, http.StatusInternalServerError, "internal server error")
		}

		return
	}

	ctx.JSON(http.StatusOK, task)
}

// @Summary     Transition task status
// @Description Change task status (todo -> in_progress -> done, or in_progress -> todo)
// @ID          transition-task
// @Tags        tasks
// @Accept      json
// @Produce     json,application/problem+json
// @Param       id      path     string                true "Task ID"
// @Param       request body     request.TransitionTask  true "New status"
// @Success     200     {object} entity.Task
// @Failure     400     {object} problem.Detail
// @Failure     401     {object} problem.Detail
// @Failure     403     {object} problem.Detail
// @Failure     404     {object} problem.Detail
// @Failure     500     {object} problem.Detail
// @Security    BearerAuth
// @Router      /tasks/{id}/status [patch]
func (r *V1) transitionTask(ctx *gin.Context, m *managementRequest) {
	taskID := ctx.Param("taskId")

	var body request.TransitionTask

	if !r.bind(ctx, &body) {
		return
	}

	task, err := r.tk.Transition(ctx.Request.Context(), m.Actor.ID, taskID, body.Status)
	if err != nil {
		r.l.Error(err, "restapi - v1 - transitionTask")

		switch {
		case errors.Is(err, entity.ErrTaskNotFound):
			problem.Abort(ctx, http.StatusNotFound, "task not found")
		case errors.Is(err, entity.ErrTaskForbidden):
			problem.Abort(ctx, http.StatusForbidden, "forbidden")
		case errors.Is(err, entity.ErrInvalidTransition):
			problem.Abort(ctx, http.StatusBadRequest, "invalid status transition")
		default:
			problem.Abort(ctx, http.StatusInternalServerError, "internal server error")
		}

		return
	}

	ctx.JSON(http.StatusOK, task)
}

// @Summary     Delete task
// @Description Delete a task by ID
// @ID          delete-task
// @Tags        tasks
// @Param       id  path     string true "Task ID"
// @Success     204 "No Content"
// @Failure     401 {object} problem.Detail
// @Failure     403 {object} problem.Detail
// @Failure     404 {object} problem.Detail
// @Failure     500 {object} problem.Detail
// @Security    BearerAuth
// @Router      /tasks/{id} [delete]
func (r *V1) deleteTask(ctx *gin.Context, m *managementRequest) {
	taskID := ctx.Param("taskId")

	err := r.tk.Delete(ctx.Request.Context(), m.Actor.ID, taskID)
	if err != nil {
		r.l.Error(err, "restapi - v1 - deleteTask")

		if errors.Is(err, entity.ErrTaskNotFound) {
			problem.Abort(ctx, http.StatusNotFound, "task not found")

			return
		}

		problem.Abort(ctx, http.StatusInternalServerError, "internal server error")

		return
	}

	ctx.Status(http.StatusNoContent)
}
