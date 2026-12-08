add_library(hv_vector examples/basic.cpp examples/calls.cpp)
# Includes are repository-relative, such as "content/ds/vector/impl.hpp".
target_include_directories(hv_vector PUBLIC "${PROJECT_SOURCE_DIR}")
target_link_libraries(hv_vector PUBLIC hv::trace hv::calls)

if(BUILD_TESTING AND NOT EMSCRIPTEN)
    add_executable(hv_vector_tests tests/vector_test.cpp)
    target_link_libraries(hv_vector_tests PRIVATE hv_vector Catch2::Catch2WithMain)
    # The snapshot test finds its file through a repository-relative source path.
    catch_discover_tests(hv_vector_tests WORKING_DIRECTORY "${PROJECT_SOURCE_DIR}")
endif()
